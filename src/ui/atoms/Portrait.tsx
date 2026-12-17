import { memo, useId, type CSSProperties, type ReactNode } from 'react';
import type { AvatarView } from '../presenters/avatar';
import type { PortraitPaintingView } from '../presenters/sceneArtView';
import { gradeMatrix, HOUR_GRADES, type BustPaintingView } from '../presenters/walkerArtView';
import { Bust, PaintedBustObjects } from './avatar/Bust';
import { Scribe } from './portrait/Scribe';

/** The opening of the niche, a round arch on its two jambs, in the 100 x 124 box. */
const ARCH = 'M7 124V50C7 26 26.2 7 50 7S93 26 93 50V124Z';
/** The niche's outer edge, the frame around the arch. */
const FRAME = 'M1.5 124V50C1.5 23 23.2 1.5 50 1.5S98.5 23 98.5 50V124Z';

/**
 * The box a painted portrait fills (painted-portrait S1): the niche's own view box. `tools/art/portrait` maps each
 * painting into it by its eyes, onto the drawn eyes, so the bust's anchors fall on the painting.
 */
export const PORTRAIT_FRAME = { x: 0, y: 0, width: 100, height: 124 } as const;

/** Where the character's bust stands in the niche: its 100-unit box, enlarged and lowered under the arch. */
const CHARACTER_PLACE = 'translate(-10 10) scale(1.2)';

/** The night's light the painted portrait takes in the dark theme (painted-portrait S3), the painted walker's own, computed once. */
const NIGHT = gradeMatrix(HOUR_GRADES.night);

/**
 * A painted panel portrait of the era (M11 S1-S2): a figure under a round arch, its field the sky
 * for the character and lamplight for the scribe, clipped to the arch, with a molding along it. It
 * is decoration, hidden from screen readers; the clip's id is unique in the window, so two open views
 * never share it. A painting of the figure (letter-art S2) lies over the drawn one under the arch, one
 * image per theme, and the stylesheet shows the current theme's. A painted figure (painted-portrait S1)
 * takes the drawn figure's place instead, in both themes: `children` lies under it and `over` over it, both
 * where the drawn figure stands, and the niche defines the night's filter the stylesheet lays on its pictures in
 * the dark theme (S3), as on the painted walker: a drawn object keeps the dark theme's own colours. The light of the
 * painted lantern (portrait-lantern S1) lies right over the painted figure, under `over`, ungraded, and the stylesheet
 * shows it in the dark theme only.
 */
function Niche({
	who,
	place,
	painting = null,
	figure = null,
	lamp = null,
	over = null,
	children,
}: {
	readonly who: 'character' | 'scribe';
	readonly place: string;
	readonly painting?: PortraitPaintingView | null;
	readonly figure?: string | null;
	readonly lamp?: string | null;
	readonly over?: ReactNode;
	readonly children: ReactNode;
}) {
	const clip = `dromos-portrait-${who}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
	const painted = figure !== null;
	return (
		<svg
			className={`dromos-portrait-art is-niche is-${who}${painted ? ' has-painted-figure' : ''}`}
			viewBox="0 0 100 124"
			aria-hidden="true"
			focusable="false"
			style={painted ? ({ '--dromos-portrait-night': `url(#${clip}-night)` } as CSSProperties) : undefined}
		>
			<defs>
				<clipPath id={clip}>
					<path d={ARCH} />
				</clipPath>
				{painted ? (
					<filter id={`${clip}-night`} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
						<feColorMatrix type="matrix" values={NIGHT} />
					</filter>
				) : null}
			</defs>
			<path className="dromos-portrait-frame" d={FRAME} />
			<path className="dromos-portrait-field" d={ARCH} />
			<g clipPath={`url(#${clip})`}>
				<g transform={place}>{children}</g>
				{painted ? <image className="dromos-portrait-figure" href={figure} x={PORTRAIT_FRAME.x} y={PORTRAIT_FRAME.y} width={PORTRAIT_FRAME.width} height={PORTRAIT_FRAME.height} /> : null}
				{painted && lamp !== null ? <image className="dromos-portrait-lamp" href={lamp} x={PORTRAIT_FRAME.x} y={PORTRAIT_FRAME.y} width={PORTRAIT_FRAME.width} height={PORTRAIT_FRAME.height} /> : null}
				{painted ? <g transform={place}>{over}</g> : null}
				{painting?.light ? <PaintedFigure theme="light" href={painting.light} /> : null}
				{painting?.dark ? <PaintedFigure theme="dark" href={painting.dark} /> : null}
			</g>
			<path className="dromos-portrait-molding" d={ARCH} />
		</svg>
	);
}

/**
 * The character's portrait on the plaque (M11 S1): the figure under his arch at the stage he has
 * reached, from the young runner of the road to the sage, with the objects of his highest skills. With
 * `painting`, the user's portrait of that stage (painted-portrait S1) takes the drawn bust's place, and his
 * objects keep their spots on it (S2), with its lantern lit at night when the light was found (portrait-lantern S1)
 * and the objects he holds up in his painted hand where it was painted (S2); a stage without its painting keeps the
 * drawn bust (S4). Memoized (perf S5): the plaque draws again on every sync line and tick, the figure only when its stage or painting changes.
 */
export const CharacterPortrait = memo(function CharacterPortrait({ avatar, painting = null }: { readonly avatar: AvatarView; readonly painting?: BustPaintingView | null }) {
	if (painting === null) {
		return (
			<Niche who="character" place={CHARACTER_PLACE}>
				<Bust avatar={avatar} />
			</Niche>
		);
	}
	return (
		<Niche who="character" place={CHARACTER_PLACE} figure={painting.src} lamp={painting.lamp} over={<PaintedBustObjects avatar={avatar} paintings={painting.objects} hands={painting.hands} />}>
			<PaintedBustObjects avatar={avatar} paintings={painting.objects} under />
		</Niche>
	);
});

/**
 * The plaque's portrait as a button (stage-card S1): it holds the niche alone, so the level medallion
 * beside it keeps its own name, and it opens the stage card, a dialog. Obsidian shows its name as
 * the tooltip, so the name stays short.
 */
export function PortraitButton({ label, onOpen, children }: { readonly label: string; readonly onOpen: () => void; readonly children: ReactNode }) {
	return (
		<button type="button" className="dromos-portrait-open" aria-label={label} aria-haspopup="dialog" onClick={onOpen}>
			{children}
		</button>
	);
}

/** One theme's painting of the figure, filling the niche's box and cropped by its arch. */
function PaintedFigure({ theme, href }: { readonly theme: 'light' | 'dark'; readonly href: string }) {
	return <image className={`dromos-portrait-painting is-${theme}`} href={href} width="100" height="124" preserveAspectRatio="xMidYMid slice" />;
}

/** Esdras's portrait in his letter: the scribe under a smaller arch (M11 S2), or the user's painting of him (letter-art S2). Memoized (perf S5). */
export const ScribePortrait = memo(function ScribePortrait({ painting = null }: { readonly painting?: PortraitPaintingView | null }) {
	return (
		<Niche who="scribe" place="translate(-5 17) scale(1.1)" painting={painting}>
			<Scribe />
		</Niche>
	);
});

/**
 * A new letter's ochre wax seal (game-ui S13, M11 S2), pressed on the corner of Esdras's portrait:
 * the wax with its pale ring and a pressed star, two clay ribbon ends under it.
 */
export function WaxSeal() {
	return (
		<svg className="dromos-portrait-seal" viewBox="0 0 24 26" aria-hidden="true" focusable="false">
			<path className="dromos-portrait-ribbon" d="M9 15.6L6 25.4L8.8 23.6L10.6 25.6L12.4 16.4ZM15 15.6L18 25.4L15.2 23.6L13.4 25.6L11.6 16.4Z" />
			<path
				className="dromos-portrait-wax"
				d="M12 1.4C13.6 1.4 14.4 2.6 15.8 2.8C17.4 3 18.6 2.6 19.6 3.8C20.6 5 20.2 6.4 20.8 7.8C21.4 9.2 22.6 10 22.6 11.6C22.6 13.2 21.4 14 20.8 15.4C20.2 16.8 20.6 18.2 19.6 19.4C18.6 20.6 17.2 20.2 15.8 20.6C14.4 21 13.6 22 12 22C10.4 22 9.6 21 8.2 20.6C6.8 20.2 5.4 20.6 4.4 19.4C3.4 18.2 3.8 16.8 3.2 15.4C2.6 14 1.4 13.2 1.4 11.6C1.4 10 2.6 9.2 3.2 7.8C3.8 6.4 3.4 5 4.4 3.8C5.4 2.6 6.6 3 8.2 2.8C9.6 2.6 10.4 1.4 12 1.4Z"
			/>
			<circle className="dromos-portrait-wax-ring" cx="12" cy="11.7" r="6.4" />
			<path className="dromos-portrait-wax-mark" d="M12 7.6L13.1 10.4L16 10.6L13.8 12.5L14.5 15.4L12 13.8L9.5 15.4L10.2 12.5L8 10.6L10.9 10.4Z" />
		</svg>
	);
}
