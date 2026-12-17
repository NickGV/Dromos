import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { PaintingReporter } from '../../ports';
import { growBox, type PaintingBox } from '../presenters/paintingVariants';
import { shownPainting, sizedPaintingView, type ScenePaintingView } from '../presenters/sceneArtView';

/**
 * Where the scenes say what they painted (perf S8). The view provides it from the composition; without one,
 * as in the tests, a scene reports nothing.
 */
export const PaintingReportContext = createContext<PaintingReporter | null>(null);

/** The scene's size in CSS pixels now, and the pixel ratio of the window it is in. */
export function measureBox(target: Element): PaintingBox {
	const { width, height } = target.getBoundingClientRect();
	return { width, height, ratio: target.ownerDocument?.defaultView?.devicePixelRatio || 1 };
}

/** What `watchBox` needs of a ResizeObserver: the browser's, or a fake in the tests. */
export type BoxObserver = new (callback: ResizeObserverCallback) => Pick<ResizeObserver, 'observe' | 'disconnect'>;

/**
 * Tells `onBox` how big `target` is now and whenever it changes (perf S6): its size in CSS pixels and the
 * pixel ratio of the window it is in, which is what a painting under `background-size: cover` needs to
 * be sized by. It uses the observer of the target's own window, so a scene in a pop-out window is
 * watched there; where there is none, as in the tests, it reports the first size and watches nothing.
 * Returns the function that stops watching.
 */
export function watchBox(target: Element, onBox: (box: PaintingBox) => void, Observer: BoxObserver | undefined = target.ownerDocument?.defaultView?.ResizeObserver): () => void {
	const report = (): void => onBox(measureBox(target));
	report();
	if (typeof Observer !== 'function') return () => undefined;
	const observer = new Observer(report);
	observer.observe(target);
	return () => observer.disconnect();
}

/** Layout effects run before the first paint, which is when the scene must know its box; the server has none. */
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A scene's painting sized to its box (perf S6). Attach `ref` to the element that paints the background;
 * `painting` is the view with each theme's variant that box needs. A view without variants is returned as
 * it is and nothing is measured. The box is measured before the first paint, so the first frame already
 * has the right file, and again whenever the element is resized; it only ever grows (`growBox`), so a
 * resize never swaps a painting for a blurrier one while the scene is mounted.
 *
 * With `report` (perf S8), the scene also tells the {@link PaintingReportContext} which painting it shows
 * once it has painted: its name, the theme in view, the file it chose, its box and the width the box needs.
 * `night` is whether the scene turns to its dark painting at night in the light theme.
 */
export function useSizedPainting<V extends ScenePaintingView, E extends HTMLElement = HTMLDivElement>(view: V | null, report?: { readonly scene: string; readonly night?: boolean }): { readonly ref: RefObject<E>; readonly painting: V | null } {
	const ref = useRef<E>(null);
	const sized = view?.variants !== undefined;
	const [box, setBox] = useState<PaintingBox | null>(null);
	useBeforePaint(() => {
		const target = ref.current;
		if (!sized || !target) return undefined;
		return watchBox(target, (next) =>
			setBox((previous) => {
				const grown = growBox(previous, next);
				return previous !== null && previous.width === grown.width && previous.height === grown.height && previous.ratio === grown.ratio ? previous : grown;
			}),
		);
	}, [sized]);
	const painting = useMemo(() => (view === null ? null : sizedPaintingView(view, box)), [view, box]);
	const reporter = useContext(PaintingReportContext);
	const scene = report?.scene;
	const night = report?.night === true;
	useEffect(() => {
		const target = ref.current;
		if (reporter === null || scene === undefined || painting === null || !target) return;
		try {
			const lightTheme = target.ownerDocument?.body?.classList.contains('theme-light') ?? false;
			// A painting without variants has no box state: measure it once, here.
			const shown = shownPainting(painting, scene, { lightTheme, night }, sized ? box : measureBox(target));
			if (shown !== null) reporter.paintingShown(shown);
		} catch {
			// Reporting never breaks a scene.
		}
	}, [reporter, scene, night, painting, sized, box]);
	return { ref, painting };
}
