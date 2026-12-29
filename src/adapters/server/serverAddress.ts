/** Hosts that are this same device, where a request never crosses a network. */
const OWN_DEVICE = ['localhost', '127.0.0.1', '[::1]'];

/**
 * The root of the server from what was typed in the settings, without a trailing slash nor the version of
 * the contract, or `null` when the key must not be sent there: only `https`, and `http` for this same device.
 */
export function serverAddress(typed: string): string | null {
	let url: URL;
	try {
		url = new URL(typed.trim());
	} catch {
		return null;
	}
	const isSafe = url.protocol === 'https:' || (url.protocol === 'http:' && OWN_DEVICE.includes(url.hostname));
	if (!isSafe || url.username !== '' || url.password !== '') return null;
	return `${url.origin}${url.pathname}`.replace(/\/+$/, '').replace(/\/v1$/, '');
}

/** Whose game it is: a user on a server. Never says the key. */
export function gameAccount({ address, userId }: { readonly address: string; readonly userId: string }): string {
	return `${serverAddress(address) ?? ''} ${userId.trim()}`;
}
