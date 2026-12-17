import { useEffect, useRef, useState } from 'react';
import type { SceneVideoView } from '../presenters/sceneArtView';
import { watchSight } from './landscape/sight';
import { playWhileSeen, tellFirstSight } from './scenePlayback';

/**
 * A scene's short loop over its painting (scene-video S1-S4): muted, looping, inline, its painting as
 * the poster, so the scene shows the painting until the first frame and whenever it cannot play. It
 * plays only while seen; the stylesheet shows only the current theme's and none under reduced motion.
 * The poster is set once the video has been seen (perf S6): the browser fetches a poster even for a video
 * that is hidden, so setting it at once would load the other theme's painting too. Where nothing can tell
 * whether it is seen, as in the tests, it is set at once.
 */
export function SceneVideo({ view }: { readonly view: SceneVideoView }) {
	const ref = useRef<HTMLVideoElement>(null);
	const [seen, setSeen] = useState(() => typeof IntersectionObserver !== 'function');
	useEffect(() => {
		const video = ref.current;
		if (!video) return undefined;
		return playWhileSeen(video, video.ownerDocument, tellFirstSight((onSight) => watchSight(video, onSight), () => setSeen(true)));
	}, [view.src]);
	return <video ref={ref} className={`dromos-scene-video is-${view.theme}`} src={view.src} poster={seen ? view.poster : undefined} muted loop playsInline preload="none" />;
}
