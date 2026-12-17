import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { growBox, type PaintingBox } from '../presenters/paintingVariants';
import { sizedPaintingView, type ScenePaintingView } from '../presenters/sceneArtView';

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
	const report = (): void => {
		const { width, height } = target.getBoundingClientRect();
		onBox({ width, height, ratio: target.ownerDocument?.defaultView?.devicePixelRatio || 1 });
	};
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
 */
export function useSizedPainting<V extends ScenePaintingView, E extends HTMLElement = HTMLDivElement>(view: V | null): { readonly ref: RefObject<E>; readonly painting: V | null } {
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
	return { ref, painting };
}
