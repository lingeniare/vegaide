/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { VSBuffer, encodeBase64 } from '../../../../../base/common/buffer.js';
import { VEGA_API_BASE_URL, VEGA_ATTRIBUTION_HEADERS } from '../../../../../platform/agentHost/common/githubEndpoints.js';

const SAMPLE_RATE = 16_000;
const MIN_SEGMENT_SAMPLES = SAMPLE_RATE * 2;
const MAX_SEGMENT_SAMPLES = SAMPLE_RATE * 8;
const SILENCE_SAMPLES = SAMPLE_RATE * 0.6;
const MAX_QUEUED_SEGMENTS = 12;
const REQUEST_TIMEOUT_MS = 30_000;
const MODEL = 'microsoft/mai-transcribe-2.5';

/** Incremental dictation over the file-based transcription API, with one ordered request per utterance. */
export class VegaDictationSession {
	private readonly controller = new AbortController();
	private chunks: Uint8Array[] = [];
	private samples = 0;
	private silentSamples = 0;
	private hasSpeech = false;
	private queued = 0;
	private pending: Promise<void> = Promise.resolve();
	private failure: unknown;
	private transcript = '';

	constructor(
		private readonly token: string,
		private readonly onTranscript: (text: string) => void,
		private readonly onError: (error: unknown) => void,
		private readonly fetcher: typeof fetch = fetch,
	) { }

	push(samples: Float32Array, pcm: Uint8Array): void {
		if (this.controller.signal.aborted || this.failure) {
			return;
		}
		let energy = 0;
		for (const sample of samples) {
			energy += sample * sample;
		}
		const speech = Math.sqrt(energy / samples.length) >= 0.008;
		if (!this.hasSpeech && !speech) {
			// Retain one capture chunk as pre-roll without buffering indefinite silence.
			this.chunks = [pcm];
			this.samples = samples.length;
			return;
		}
		this.chunks.push(pcm);
		this.samples += samples.length;
		this.hasSpeech ||= speech;
		this.silentSamples = speech ? 0 : this.silentSamples + samples.length;
		if (this.samples >= MAX_SEGMENT_SAMPLES || (this.samples >= MIN_SEGMENT_SAMPLES && this.silentSamples >= SILENCE_SAMPLES)) {
			this.enqueue();
		}
	}

	async finish(): Promise<string> {
		this.enqueue();
		await this.pending;
		if (this.failure) {
			throw this.failure;
		}
		return this.transcript;
	}

	cancel(): void {
		this.controller.abort();
		this.chunks = [];
		this.samples = 0;
	}

	private enqueue(): void {
		if (!this.hasSpeech || this.controller.signal.aborted || this.failure) {
			this.chunks = [];
			this.samples = 0;
			return;
		}
		if (this.queued >= MAX_QUEUED_SEGMENTS) {
			this.fail(new Error('Transcription is taking too long to keep up with recording.'));
			return;
		}
		const audio = encodeWav(this.chunks);
		this.chunks = [];
		this.samples = 0;
		this.silentSamples = 0;
		this.hasSpeech = false;
		this.queued++;
		this.pending = this.pending.then(async () => {
			if (this.controller.signal.aborted || this.failure) {
				return;
			}
			const text = await this.transcribe(audio);
			if (text && !this.controller.signal.aborted) {
				this.transcript = [this.transcript, text.trim()].filter(Boolean).join(' ');
				this.onTranscript(this.transcript);
			}
		}).catch(error => {
			if (!this.controller.signal.aborted) {
				this.fail(error);
			}
		}).finally(() => {
			this.queued--;
		});
	}

	private fail(error: unknown): void {
		if (!this.failure) {
			this.failure = error;
			this.onError(error);
		}
	}

	private async transcribe(audio: Uint8Array): Promise<string> {
		const timeout = new AbortController();
		const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);
		try {
			const response = await this.fetcher(`${VEGA_API_BASE_URL}/audio/transcriptions`, {
				method: 'POST',
				headers: { ...VEGA_ATTRIBUTION_HEADERS, Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
				body: JSON.stringify({ model: MODEL, input_audio: { data: encodeBase64(VSBuffer.wrap(audio)), format: 'wav' } }),
				signal: AbortSignal.any([this.controller.signal, timeout.signal]),
			});
			if (!response.ok) {
				throw new Error(`Transcription request failed (HTTP ${response.status}).`);
			}
			const result: unknown = await response.json();
			const text = result && typeof result === 'object' ? (result as { text?: unknown }).text : undefined;
			if (typeof text !== 'string') {
				throw new Error('Invalid transcription response.');
			}
			return text;
		} finally {
			clearTimeout(timer);
		}
	}
}

function encodeWav(chunks: Uint8Array[]): Uint8Array {
	const length = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
	const bytes = new Uint8Array(44 + length);
	const view = new DataView(bytes.buffer);
	const write = (offset: number, text: string) => {
		for (let i = 0; i < text.length; i++) {
			bytes[offset + i] = text.charCodeAt(i);
		}
	};
	write(0, 'RIFF');
	view.setUint32(4, 36 + length, true);
	write(8, 'WAVE');
	write(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, SAMPLE_RATE, true);
	view.setUint32(28, SAMPLE_RATE * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	write(36, 'data');
	view.setUint32(40, length, true);
	let offset = 44;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return bytes;
}
