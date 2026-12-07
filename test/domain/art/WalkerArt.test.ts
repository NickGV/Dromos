import { describe, expect, it } from 'vitest';
import { NO_SCENE_ART, NO_WALKER_ART, sceneArtFrom, walkerArtFrom } from '../../../src/domain';

const file = (name: string) => ({ name, url: `app://vault/Dromos/Arte/${name}` });
const url = (name: string) => `app://vault/Dromos/Arte/${name}`;
const OBJECTS = ['atleta', 'centinela', 'lector'];

describe('walkerArtFrom: the painted walker in the art folder (landscape-art S9)', () => {
	it('finds each stage\'s walker-<stage> and each skill\'s object-<skill> by the paintings\' rules: webp, then png, then jpg, names in any case', () => {
		const art = walkerArtFrom(
			[
				file('walker-runner.png'),
				file('walker-runner.webp'),
				file('Walker-Sage.JPG'),
				file('walker-elder.jpeg'),
				file('object-atleta.jpg'),
				file('object-atleta.png'),
				file('OBJECT-Centinela.WEBP'),
			],
			OBJECTS,
		);

		expect(art).toEqual({
			stages: { runner: url('walker-runner.webp'), sage: url('Walker-Sage.JPG'), elder: url('walker-elder.jpeg') },
			portraits: {},
			lamps: {},
			hands: {},
			objects: { atleta: url('object-atleta.png'), centinela: url('OBJECT-Centinela.WEBP') },
		});
	});

	it('ignores other stages, other skills, other formats and other names', () => {
		const art = walkerArtFrom(
			[file('walker-nobody.webp'), file('object-unknown.png'), file('walker-runner.gif'), file('object-lector.webm'), file('walker-runner copy.webp'), file('walker.webp'), file('runner.webp')],
			OBJECTS,
		);

		expect(art).toEqual(NO_WALKER_ART);
		expect(walkerArtFrom([], OBJECTS)).toEqual({ stages: {}, portraits: {}, lamps: {}, hands: {}, objects: {} });
	});

	it('finds only the objects it is asked for', () => {
		expect(walkerArtFrom([file('object-maestro.webp'), file('object-lector.webp')], OBJECTS).objects).toEqual({ lector: url('object-lector.webp') });
	});

	it('leaves the scenes\' paintings to sceneArtFrom, which ignores the walker\'s files', () => {
		expect(sceneArtFrom([file('walker-runner.webp'), file('object-atleta.webp')])).toEqual(NO_SCENE_ART);
	});
});

describe('walkerArtFrom: the painted portraits in the art folder (painted-portrait S1)', () => {
	it('finds each stage\'s portrait-<stage> by the paintings\' rules: webp, then png, then jpg, names in any case', () => {
		const art = walkerArtFrom([file('portrait-runner.png'), file('portrait-runner.webp'), file('Portrait-Sage.JPG'), file('portrait-elder.jpeg'), file('walker-runner.webp')], OBJECTS);

		expect(art.portraits).toEqual({ runner: url('portrait-runner.webp'), sage: url('Portrait-Sage.JPG'), elder: url('portrait-elder.jpeg') });
		expect(art.stages).toEqual({ runner: url('walker-runner.webp') });
	});

	it('ignores other stages, other formats and other names', () => {
		expect(walkerArtFrom([file('portrait-nobody.webp'), file('portrait-runner.gif'), file('portrait.webp'), file('portrait-runner-light.webp'), file('runner.webp')], OBJECTS).portraits).toEqual({});
		expect(NO_WALKER_ART.portraits).toEqual({});
	});

	it('finds each portrait\'s lantern light, portrait-<stage>-lamp, by the same rules, apart from the portraits (portrait-lantern S1)', () => {
		const art = walkerArtFrom([file('portrait-runner-lamp.png'), file('portrait-runner-lamp.webp'), file('Portrait-Sage-Lamp.JPG'), file('portrait-runner.webp'), file('portrait-elder-lamp.webp')], OBJECTS);

		expect(art.lamps).toEqual({ runner: url('portrait-runner-lamp.webp'), sage: url('Portrait-Sage-Lamp.JPG'), elder: url('portrait-elder-lamp.webp') });
		expect(art.portraits).toEqual({ runner: url('portrait-runner.webp') });
		expect(walkerArtFrom([file('portrait-nobody-lamp.webp'), file('portrait-lamp.webp'), file('portrait-runner-lamp.gif'), file('walker-runner-lamp.webp')], OBJECTS).lamps).toEqual({});
		expect(NO_WALKER_ART.lamps).toEqual({});
	});

	it('finds the portrait\'s raised hand holding a skill\'s object, portrait-hand-<skill>, by the same rules, for the skills it is asked for (portrait-lantern-hand S2)', () => {
		const art = walkerArtFrom([file('portrait-hand-lector.png'), file('portrait-hand-lector.webp'), file('Portrait-Hand-Atleta.JPG'), file('portrait-hand-maestro.webp'), file('object-lector.webp')], OBJECTS);

		expect(art.hands).toEqual({ lector: url('portrait-hand-lector.webp'), atleta: url('Portrait-Hand-Atleta.JPG') });
		expect(art.objects).toEqual({ lector: url('object-lector.webp') });
		expect(walkerArtFrom([file('portrait-hand.webp'), file('portrait-hand-lector.gif'), file('hand-lector.webp')], OBJECTS).hands).toEqual({});
		expect(NO_WALKER_ART.hands).toEqual({});
	});

	it('leaves the portraits to the character, so the scenes ignore them', () => {
		expect(sceneArtFrom([file('portrait-runner.webp'), file('portrait-runner-lamp.webp'), file('portrait-hand-lector.webp')])).toEqual(NO_SCENE_ART);
	});
});
