/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/


/**
 * Taken from https://github.com/microsoft/vscode/blob/e8e6e1f69c34232ea2668d3ea2c1c0393303474f/src/vs/workbench/api/common/extHostAuthentication.ts#L122-L136
 * Given a task with the same key, it will only run one at a time and will return the same promise for all calls with the same key.
 */
export class TaskSingler<T> {
	private _inFlightPromises = new Map<string, Promise<T>>();
	getOrCreate(key: string, promiseFactory: () => Promise<T>) {
		const inFlight = this._inFlightPromises.get(key);
		if (inFlight) {
			return inFlight;
		}

		let promise: Promise<T>;
		promise = promiseFactory().finally(() => {
			if (this._inFlightPromises.get(key) === promise) {
				this._inFlightPromises.delete(key);
			}
		});
		this._inFlightPromises.set(key, promise);

		return promise;
	}

	/**
	 * Forget all in-flight promises. Promises already handed out still settle
	 * for their existing awaiters, but new callers start fresh work instead of
	 * joining a lookup that may have been started before a state change.
	 */
	clear(): void {
		this._inFlightPromises.clear();
	}
}