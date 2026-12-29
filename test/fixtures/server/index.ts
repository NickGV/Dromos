import { vi } from 'vitest';

// Literal paths: tsconfig has no resolveJsonModule, so JSON is loaded through Vitest instead of `import`.
const PATHS = { state: './state.json', ledger: './ledger.json', purse: './purse.json', tasks: './tasks.json' } as const;

/** An answer of the server, a new copy each time. */
export async function serverFixture(name: keyof typeof PATHS): Promise<unknown> {
	const module = await vi.importActual<{ default: unknown }>(PATHS[name]);
	return structuredClone(module.default);
}
