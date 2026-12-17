import { memo } from 'react';
import { describe, expect, it } from 'vitest';
import { CharacterPortrait, ScribePortrait } from '../../src/ui/atoms/Portrait';
import { StallArt } from '../../src/ui/atoms/StallArt';
import { ShopPanel } from '../../src/ui/containers/ShopPanel';
import { Scene } from '../../src/ui/organisms/Scene';

// There is no DOM in the tests to count renders in, so this pins that the heavy drawings stay memoized (perf S5):
// a memo component is a different kind of element from a plain function, and unwrapping one would draw it on every tick again.
const MEMO = memo(() => null).$$typeof;

describe('the heavy drawings are memoized (perf S5)', () => {
	it.each([
		['Scene', Scene],
		['StallArt', StallArt],
		['ShopPanel', ShopPanel],
		['CharacterPortrait', CharacterPortrait],
		['ScribePortrait', ScribePortrait],
	])('%s', (_name, component) => {
		expect((component as unknown as { $$typeof: symbol }).$$typeof).toBe(MEMO);
	});
});
