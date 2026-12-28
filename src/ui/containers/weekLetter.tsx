import { useCallback, useEffect, useRef, useState } from 'react';
import type { LoadWeeklyLetter } from '../../application';
import type { WeeklyLetter } from '../../domain';
import type { Translator } from '../../i18n';
import type { DeviceStore } from '../../ports';
import type { MarkdownRender } from '../atoms/MarkdownBlock';
import { WeekLetter } from '../organisms/WeekLetter';
import { openLetterView, sealedLetterView, weekLetterMark, type OpenLetterView, type SealedLetterView, type WeekLetterMark } from '../presenters/weekLetterView';
import type { CardModal } from './LibraryPanel';
import type { OpenCard } from './shopActions';

/** Where the device keeps the mark of the last weekly letter it opened (the store adds its `dromos:` prefix). */
export const WEEK_LETTER_READ_KEY = 'week-letter-read';

/** What this device kept of the last weekly letter it opened, as stored; `null` before the first one. */
export function storedWeekLetterMark(store: DeviceStore): unknown {
	return store.read(WEEK_LETTER_READ_KEY);
}

/** Marks `letter` read on this device alone (weekly-letter S7), and answers with the mark it kept. */
export function markWeekLetterRead(letter: WeeklyLetter, store: DeviceStore): WeekLetterMark {
	const mark = weekLetterMark(letter);
	store.write(WEEK_LETTER_READ_KEY, mark);
	return mark;
}

/**
 * Opens the letter over the workspace, in the library book card's modal at the stage card's width.
 * However it closes ("Doblar la carta", Escape, its close button, the view closing), `onClosed` runs
 * and the focus goes back to the sealed letter, when it is still drawn.
 */
export function openWeekLetterCard(open: OpenCard, view: OpenLetterView, renderMarkdown: MarkdownRender, lang: string, sealed: () => HTMLElement | null, onClosed: () => void): CardModal {
	const card: CardModal = open({
		label: view.ariaLabel,
		lang,
		className: 'dromos-letter-modal',
		content: <WeekLetter view={view} renderMarkdown={renderMarkdown} onFold={() => card.close()} />,
		onClose: () => {
			onClosed();
			const button = sealed();
			if (button?.isConnected) button.focus({ preventScroll: true });
		},
	});
	return card;
}

export interface WeekLetterDeps {
	/** The newest letter of the week, read from the vault. Never rejects. */
	readonly loadWeeklyLetter: Pick<LoadWeeklyLetter, 'execute'>;
	readonly deviceStore: DeviceStore;
	readonly openCard: OpenCard;
	readonly renderMarkdown: MarkdownRender;
}

/** The sealed letter as the week card draws it, or `null` while there is none, and the function that reads the vault again. */
export interface WeekLetterState {
	readonly sealed: { readonly view: SealedLetterView; readonly onOpen: () => void } | null;
	readonly read: () => Promise<void>;
}

/** The weekly letter of an open view: what the vault holds, whether this device opened it, and its modal, which closes with the view. */
export function useWeekLetter(deps: WeekLetterDeps, t: Translator, language: string, button: () => HTMLElement | null): WeekLetterState {
	const [letter, setLetter] = useState<WeeklyLetter | null>(null);
	const [mark, setMark] = useState<unknown>(() => storedWeekLetterMark(deps.deviceStore));
	const card = useRef<CardModal | null>(null);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			card.current?.close();
		};
	}, []);
	const read = useCallback(async (): Promise<void> => {
		const newest = await deps.loadWeeklyLetter.execute();
		if (mounted.current) setLetter(newest);
	}, [deps]);
	if (letter === null) return { sealed: null, read };
	const onOpen = (): void => {
		if (card.current) return;
		setMark(markWeekLetterRead(letter, deps.deviceStore));
		card.current = openWeekLetterCard(deps.openCard, openLetterView(letter, t), deps.renderMarkdown, language, button, () => {
			card.current = null;
		});
	};
	return { sealed: { view: sealedLetterView(letter, mark, t), onOpen }, read };
}
