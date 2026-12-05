// Your surahs (SEAL-4, SEAL-5; Revisely Dev; boards ~/Documents/revisely-today-mocks/surah-map-dec3/round5): what he picked as cards in
// sets by juz, his seals, and the Qur'an seal. One screen, four views by its params: Your surahs (the set it leads with, the seal shelf),
// a juz's set, all sets, and Your seals. Edit (his picks) and What's next are sheets over it.

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { TopSafeAreaView } from '../../components/SafeAreaView';
import { pageCount, pagesProgress, progressWords, SurahCardView } from '../../components/surahSets/SurahCard';
import { GOLD, QuranSeal, Seal, type SealState } from '../../components/surahSets/Seal';
import { Sheet } from '../../components/v2/Sheet';
import { Tap } from '../../components/v2/Tap';
import { Text } from '../../components/v2/Text';
import { TopBar } from '../../components/v2/TopBar';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { useSurahSets } from '../../hooks/useSurahSets';
import { formatNumber, formatPercentage, t } from '../../i18n';
import { between } from '../../i18n/between';
import { surahName } from '../../lib/passages';
import { getSurah } from '../../lib/quranData';
import { ayahKey, pageOfAyah } from '../../lib/ayahKeys';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import { juzAyahs } from '../../lib/surahSets/juz';
import { firstOpenAyah } from '../../lib/surahSets/start';
import { BADGES, surahLength, type JuzPart, type PickSet, type SurahCard, type SurahSets } from '../../lib/surahSets/model';
import { logger } from '../../lib/logger';
import { useTabBarFootprint } from '../../navigation/TabBar';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { typeV2 } from '../../theme/v2';

type Nav = NativeStackNavigationProp<HomeStackParamList>;
type View_ = 'main' | 'set' | 'sets' | 'seals';
const M = 16;

/** "Al-Kahf seals Juz 16: 2.9 pages to go" (SEAL-4): what is memorized and his picks, the pick that seals a juz soonest. */
function sealWords(s: { juz: number; left: number; picks: number[] }): string {
  const at = { juz: formatNumber(s.juz), ...pageCount(s.left) };
  if (s.picks.length <= 1) return t('surahSets.next.seals', { surah: surahName(s.picks[0] ?? 1), ...at });
  return t('surahSets.next.sealsWith', { surah: surahName(s.picks[0]), more: formatNumber(s.picks.length - 1), ...at });
}

/** A juz's seal: gold when whole; dashed for the juz he is memorizing in (SEAL-4), else, with none chosen, the one his picks would seal. */
function sealState(m: SurahSets, juz: number): { state: SealState; frac: number } {
  const j = m.juz[juz - 1];
  const frac = j.pages > 0 ? j.memorized / j.pages : 0;
  if (j.sealed) return { state: 'gold', frac: 1 };
  if (m.currentJuz != null) return { state: juz === m.currentJuz ? 'next' : 'part', frac };
  if (j.sealable) return { state: 'next', frac: 0 };
  return { state: 'part', frac };
}

/** The seal the shelf shows after his: the juz he is memorizing in, else the one his picks would seal soonest. */
function nextJuz(m: SurahSets): number | null {
  if (m.currentJuz != null && !m.juz[m.currentJuz - 1].sealed) return m.currentJuz;
  return m.nextSeal?.juz ?? null;
}

export default function SurahSetsScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<HomeStackParamList, 'SurahSets'>>();
  const view: View_ = route.params?.view ?? 'main';
  const { palette } = useTheme();
  const footprint = useTabBarFootprint();
  const { model, picks, togglePick, choose } = useSurahSets();
  const [sheet, setSheet] = useState<'edit' | 'next' | null>(null);
  // Home's "Choose a surah" and a finished surah's moment (SEAL-9, SEAL-6) open here with What's next, or Edit with nothing left to start.
  const choosing = route.params?.choose === true;
  useEffect(() => {
    if (!choosing) return;
    setSheet(model.cards.some((c) => !c.done) ? 'next' : 'edit');
    navigation.setParams({ choose: undefined });
    // Once for each time it is asked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choosing]);
  const open = (v: View_, juz?: number) => navigation.push('SurahSets', { view: v, juz });
  const { pages } = useApp();
  const memorized = useMemo(() => new Set(memorizedAyahs(pages)), [pages]);
  // A card chooses its surah (SEAL-8): it is the one he is memorizing, and the memorizing page opens at its first open ayah. One
  // memorized whole opens at its start, to read.
  // Another surah while one is chosen asks first (SEAL-8; Majd, Dec 5 2026: "clicking a different surah ... shouldn't automatically
  // switch my surah there should be some confirmation pop up thing"). `first` runs before it goes (What's next closes).
  const start = (card: SurahCard, first?: () => void) => {
    if (card.done) {
      first?.();
      navigation.navigate('QuranReader', { pageNumber: pageOfAyah(ayahKey(card.surah, 1)) });
      return;
    }
    const go = () => {
      first?.();
      choose(card.surah).catch((err) => logger.warn('Could not choose the surah to memorize', err));
      navigation.navigate('QuranReader', { pageNumber: pageOfAyah(firstOpenAyah(card.surah, memorized)), memorizing: true });
    };
    const now = model.current;
    if (!now || now.surah === card.surah) {
      go();
      return;
    }
    Alert.alert(t('surahSets.switchAsk.title', { surah: surahName(card.surah) }), t('surahSets.switchAsk.body', { surah: surahName(now.surah) }), [
      { text: t('surahSets.switchAsk.cancel'), style: 'cancel' },
      { text: t('surahSets.switchAsk.switch'), onPress: go },
    ]);
  };
  const title = view === 'seals' ? t('surahSets.seals.title') : view === 'sets' ? t('surahSets.sets.title') : view === 'set' ? t('surahSets.set.juz', { juz: formatNumber(route.params?.juz ?? 1) }) : t('surahSets.title');
  const edit = view === 'main' ? <Tap onPress={() => setSheet('edit')} accessibilityRole="button" testID="surah-sets-edit"><Text style={[typeV2.body, { color: palette.accentText }]} maxFontSizeMultiplier={1.4}>{t('surahSets.editAction')}</Text></Tap> : undefined;
  return (
    <TopSafeAreaView style={[styles.fill, { backgroundColor: palette.bg }]}>
      <TopBar title={title} onBack={() => navigation.goBack()} right={edit} />
      <ScrollView contentContainerStyle={{ paddingBottom: footprint + 40 }} testID={`surah-sets-${view}`}>
        {view === 'main' ? <Main model={model} picks={picks} onOpen={open} onSheet={setSheet} onStart={start} /> : null}
        {view === 'set' ? <SetPage model={model} juz={route.params?.juz ?? model.sets[0]?.juz ?? 1} onAdd={(s) => togglePick(s)} onStart={start} /> : null}
        {view === 'sets' ? <AllSets model={model} onOpen={(j) => open('set', j)} /> : null}
        {view === 'seals' ? <Seals model={model} onOpen={(j) => open('set', j)} /> : null}
      </ScrollView>
      <EditSheet visible={sheet === 'edit'} picks={picks} model={model} onClose={() => setSheet(null)} onToggle={(s) => togglePick(s)} />
      <NextSheet visible={sheet === 'next'} model={model} onClose={() => setSheet(null)} onStart={(c) => start(c, () => setSheet(null))} />
    </TopSafeAreaView>
  );
}

function Label({ text, right }: { text: string; right?: React.ReactNode }) {
  const { palette } = useTheme();
  return (
    <View style={styles.label}>
      <Text style={[typeV2.meta, styles.caps, { color: palette.secondary }]} maxFontSizeMultiplier={1.3}>{text}</Text>
      {right}
    </View>
  );
}

function Button({ text, onPress, testID }: { text: string; onPress: () => void; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View style={styles.buttonRow}>
      <Tap onPress={onPress} accessibilityRole="button" style={[styles.button, { backgroundColor: palette.primary }]} testID={testID}>
        <Text style={[typeV2.body, styles.strong, { color: palette.onPrimary }]} maxFontSizeMultiplier={1.4}>{text}</Text>
      </Tap>
    </View>
  );
}

function SetPanel({ model, set, onOpen, onStart }: { model: SurahSets; set: PickSet; onOpen?: () => void; onStart: (card: SurahCard) => void }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const n = Math.min(set.cards.length, 3);
  const cardW = Math.min(150, (width - 2 * M - 12 * (n - 1)) / n);
  const done = set.cards.filter((c) => c.done).length;
  const { state, frac } = sealState(model, set.juz);
  const sealed = model.juz[set.juz - 1].sealed;
  const status = sealed
    ? t('surahSets.set.sealed', { done: formatNumber(done), count: formatNumber(set.cards.length) })
    : set.done
      ? t('surahSets.set.complete')
      : t('surahSets.set.ofDone', { done: formatNumber(done), count: formatNumber(set.cards.length) });
  const head = (
    <View style={styles.setHead}>
      <View style={styles.flex}>
        <Text style={[typeV2.meta, styles.caps, { color: palette.secondary }]} maxFontSizeMultiplier={1.3}>{t('surahSets.set.label', { juz: formatNumber(set.juz) })}</Text>
        <Text style={[typeV2.body, styles.strong, { color: sealed || set.done ? GOLD.lo : palette.text }]}>{status}</Text>
      </View>
      <Seal juz={set.juz} size={52} state={state} frac={frac} />
    </View>
  );
  return (
    <View style={styles.block} testID={`surah-set-${set.juz}`}>
      {onOpen ? <Tap onPress={onOpen} accessibilityRole="button">{head}</Tap> : head}
      <View style={styles.cards}>
        {set.cards.map((c) => <SurahCardView key={c.surah} card={c} width={cardW} active={c.surah === model.current?.surah} onPress={() => onStart(c)} testID={`surah-card-${c.surah}`} />)}
      </View>
    </View>
  );
}

function SealShelf({ model, onSeeAll, onOpenJuz }: { model: SurahSets; onSeeAll: () => void; onOpenJuz: (juz: number) => void }) {
  const { palette } = useTheme();
  const nextAt = nextJuz(model);
  const next = nextAt != null ? { juz: nextAt, ...sealState(model, nextAt) } : null;
  return (
    <View style={styles.block} testID="surah-sets-shelf">
      <Label text={t('surahSets.seals.label')} right={<Tap onPress={onSeeAll} accessibilityRole="button" testID="surah-sets-see-all"><Text style={[typeV2.meta, styles.strong, { color: palette.accentText }]} maxFontSizeMultiplier={1.4}>{t('surahSets.seals.seeAll')}</Text></Tap>} />
      <View style={styles.shelf}>
        {model.sealed.map((j) => (
          <Tap key={j} onPress={() => onOpenJuz(j)} accessibilityRole="button" accessibilityLabel={t('surahSets.seals.a11ySeal', { juz: formatNumber(j) })} testID={`surah-shelf-${j}`}>
            <Seal juz={j} size={44} state="gold" />
          </Tap>
        ))}
        {next ? (
          <Tap onPress={() => onOpenJuz(next.juz)} accessibilityRole="button" accessibilityLabel={t('surahSets.set.juz', { juz: formatNumber(next.juz) })} testID={`surah-shelf-${next.juz}`}>
            <Seal juz={next.juz} size={44} state="next" frac={next.frac} />
          </Tap>
        ) : null}
        <View style={styles.shelfWords}>
          <Text style={[typeV2.body, styles.strong, { color: palette.text }]}>{[t('surahSets.seals.of30', { count: formatNumber(model.sealed.length) }), t('surahSets.seals.ofQuran', { pct: formatPercentage(model.total * 100) })].join(between())}</Text>
          {next ? <Text style={[typeV2.meta, { color: palette.secondary }]}>{t('surahSets.seals.next', { juz: formatNumber(next.juz) })}</Text> : null}
        </View>
      </View>
    </View>
  );
}

function Main({ model, picks, onOpen, onSheet, onStart }: { model: SurahSets; picks: number[]; onOpen: (v: View_, juz?: number) => void; onSheet: (s: 'edit' | 'next') => void; onStart: (card: SurahCard) => void }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  if (picks.length === 0) {
    return (
      <View>
        <View style={styles.hero}>
          <Text style={[typeV2.largeTitle, styles.center, { color: GOLD.lo }]}>{t('surahSets.main.pickLove')}</Text>
          <Text style={[typeV2.body, styles.center, { color: palette.secondary }]}>{t('surahSets.main.pickLoveSub')}</Text>
        </View>
        <Button text={t('surahSets.main.choose')} onPress={() => onSheet('edit')} testID="surah-sets-choose" />
        <SealShelf model={model} onSeeAll={() => onOpen('seals')} onOpenJuz={(j) => onOpen('set', j)} />
      </View>
    );
  }
  const cur = model.current;
  const set = model.featured;
  const doneAny = model.cards.some((c) => c.done);
  let big: string;
  let sub: string;
  if (cur) {
    // The surah he is memorizing leads, by name, with how far along (SEAL-4; Majd, Dec 4 2026: "i just want it to be clear what my
    // active surah i'm memorizing is and it's easy to switch and track").
    big = surahName(cur.surah);
    sub = progressWords(cur.memorized, cur.pages);
  } else if (doneAny) {
    big = t('surahSets.main.pickNext');
    sub = t('surahSets.main.toGo', { left: formatNumber(model.cards.filter((c) => !c.done).length), count: formatNumber(model.cards.length) });
  } else {
    big = t('surahSets.main.startAny', { count: model.cards.length });
    sub = model.nextSeal ? sealWords(model.nextSeal) : set ? t('surahSets.main.smallest', { juz: formatNumber(set.juz), ...pageCount(set.left) }) : '';
  }
  const few = model.cards.length <= 3;
  const cardW = (width - 2 * M - 24) / 3;
  return (
    <View>
      <View style={styles.hero}>
        {cur ? <Text style={[typeV2.meta, styles.caps, { color: palette.accentText }]} maxFontSizeMultiplier={1.3} testID="surah-sets-now">{t('surahSets.main.memorizingNow')}</Text> : null}
        <Text style={[typeV2.largeTitle, styles.center, { color: palette.text }]} testID="surah-sets-title">{big}</Text>
        {sub ? <Text style={[typeV2.body, styles.center, styles.strong, { color: palette.accentText }]} testID="surah-sets-sub">{sub}</Text> : null}
        {cur ? (
          <View style={[styles.bar, { backgroundColor: palette.separator }]} accessible={false}>
            <View style={[styles.barFill, { width: `${Math.round(pagesProgress(cur.memorized, cur.pages).fraction * 100)}%`, backgroundColor: GOLD.mid }]} />
          </View>
        ) : null}
      </View>
      {/* The one button, first under the headline (SEAL-8; Majd, Dec 4 2026: "i kinda thought the seal thing would have some sort of
          button to let me start memorizing"): Continue goes on in the surah he is memorizing; with none chosen, Start a surah opens
          What's next, where a card chooses one. */}
      <Button
        text={cur ? t('surahSets.main.continue', { surah: surahName(cur.surah) }) : model.cards.some((c) => !c.done) ? t('surahSets.main.startOne') : t('surahSets.main.choose')}
        onPress={() => (cur ? onStart(cur) : model.cards.some((c) => !c.done) ? onSheet('next') : onSheet('edit'))}
        testID="surah-sets-next"
      />
      {cur ? (
        <View style={styles.switchRow}>
          <Tap onPress={() => onSheet('next')} accessibilityRole="button" hitSlop={8} testID="surah-sets-switch">
            <Text style={[typeV2.body, styles.strong, { color: palette.accentText }]} maxFontSizeMultiplier={1.4}>{t('surahSets.main.switchSurah')}</Text>
          </Tap>
        </View>
      ) : null}
      {few ? (
        <View style={styles.block}>
          <Label text={t('surahSets.main.yours')} />
          <View style={styles.cards}>{model.cards.map((c) => <SurahCardView key={c.surah} card={c} width={cardW} active={c.surah === model.current?.surah} onPress={() => onStart(c)} testID={`surah-card-${c.surah}`} />)}</View>
        </View>
      ) : set ? (
        <SetPanel model={model} set={set} onOpen={() => onOpen('set', set.juz)} onStart={onStart} />
      ) : null}
      <SealShelf model={model} onSeeAll={() => onOpen('seals')} onOpenJuz={(j) => onOpen('set', j)} />
      {!few ? (
        <View style={styles.buttonRow}>
          <Tap onPress={() => onOpen('sets')} accessibilityRole="button" testID="surah-sets-all">
            <Text style={[typeV2.body, styles.strong, { color: palette.accentText }]} maxFontSizeMultiplier={1.4}>{t('surahSets.main.allSets', { count: model.sets.length })}</Text>
          </Tap>
        </View>
      ) : null}
    </View>
  );
}

function partName(part: JuzPart): string {
  const name = surahName(part.surah);
  if (part.whole) return name;
  const count = Math.max(1, Math.round(part.pages));
  return part.firstAyah === 1 ? t('surahSets.set.first', { surah: name, count }) : t('surahSets.set.last', { surah: name, count });
}

function SetPage({ model, juz, onAdd, onStart }: { model: SurahSets; juz: number; onAdd: (surah: number) => void; onStart: (card: SurahCard) => void }) {
  const { palette } = useTheme();
  const j = model.juz[juz - 1];
  const set = model.sets.find((s) => s.juz === juz);
  const { state, frac } = sealState(model, juz);
  const now = j.pages > 0 ? (j.memorized / j.pages) * 100 : 0;
  const then = j.pages > 0 ? (j.withPicks / j.pages) * 100 : 0;
  const picked = new Set(model.cards.map((c) => c.surah));
  const missing = j.parts.filter((p) => !picked.has(p.surah) && p.memorized < p.pages - 1e-9);
  const sealWords = j.sealed ? t('surahSets.set.sealedJuz') : j.sealable ? t('surahSets.set.finishSeals', { juz: formatNumber(juz) }) : t('surahSets.set.alsoNeed', { juz: formatNumber(juz) });
  return (
    <View>
      <View style={styles.setTop}>
        <Seal juz={juz} size={92} state={state} frac={frac} testID="surah-set-seal" />
        <Text style={[typeV2.title, styles.center, { color: palette.text }]}>{then > now + 0.5 ? t('surahSets.set.nowThen', { now: formatPercentage(now), then: formatPercentage(then) }) : t('surahSets.set.now', { now: formatPercentage(now) })}</Text>
      </View>
      {set ? <SetPanel model={model} set={set} onStart={onStart} /> : null}
      <View style={styles.block}>
        <Text style={[typeV2.body, styles.strong, { color: j.sealed || j.sealable ? GOLD.lo : palette.text }]}>{sealWords}</Text>
      </View>
      {!j.sealed && !j.sealable
        ? missing.map((p) => (
            <View key={p.surah} style={[styles.row, { borderTopColor: palette.separator }]}>
              <View style={styles.flex}>
                <Text style={[typeV2.body, styles.strong, { color: palette.text }]}>{partName(p)}</Text>
                <Text style={[typeV2.meta, { color: palette.secondary }]}>{t('surahSets.set.notPicked', pageCount(p.pages))}</Text>
              </View>
              <Tap onPress={() => onAdd(p.surah)} accessibilityRole="button" style={[styles.add, { backgroundColor: palette.fill }]} testID={`surah-set-add-${p.surah}`}>
                <Text style={[typeV2.body, styles.strong, { color: palette.text }]} maxFontSizeMultiplier={1.4}>{t('surahSets.set.add')}</Text>
              </Tap>
            </View>
          ))
        : null}
    </View>
  );
}

function AllSets({ model, onOpen }: { model: SurahSets; onOpen: (juz: number) => void }) {
  const { palette } = useTheme();
  const rows = [...model.sets].sort((a, b) => Number(a.done) - Number(b.done) || a.left - b.left || a.juz - b.juz);
  return (
    <View>
      <Text style={[typeV2.meta, styles.intro, { color: palette.secondary }]}>{t('surahSets.sets.intro')}</Text>
      {rows.map((s) => {
        const { state, frac } = sealState(model, s.juz);
        return (
          <Tap key={s.juz} onPress={() => onOpen(s.juz)} accessibilityRole="button" style={[styles.row, { borderTopColor: palette.separator }]} testID={`surah-sets-row-${s.juz}`}>
            <Seal juz={s.juz} size={40} state={state} frac={frac} />
            <View style={styles.flex}>
              <Text style={[typeV2.body, styles.strong, { color: palette.text }]}>{t('surahSets.set.juz', { juz: formatNumber(s.juz) })}</Text>
              <Text style={[typeV2.meta, { color: s.done ? GOLD.lo : palette.secondary }]}>{s.done ? t('surahSets.sets.complete') : `${t('surahSets.sets.surahs', { count: s.cards.length })}${between()}${t('surahSets.sets.pagesLeft', pageCount(s.left))}`}</Text>
            </View>
            <View style={styles.minis}>{s.cards.map((c) => <SurahCardView key={c.surah} card={c} width={40} small />)}</View>
          </Tap>
        );
      })}
    </View>
  );
}

function Seals({ model, onOpen }: { model: SurahSets; onOpen: (juz: number) => void }) {
  const { palette } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const per = fontScale > 1.3 && width < 400 ? 5 : 6;
  const size = Math.min(52, (width - 44) / per - 10);
  const rows = Array.from({ length: 30 / per }, (_, r) => Array.from({ length: per }, (_, i) => r * per + i + 1));
  const n = model.sealed.length;
  const names: Record<number, string> = { 1: t('surahSets.seals.badge1'), 5: t('surahSets.seals.badge5'), 10: t('surahSets.seals.badge10'), 15: t('surahSets.seals.badge15'), 20: t('surahSets.seals.badge20'), 30: t('surahSets.seals.badge30') };
  return (
    <View>
      <View style={styles.hero}>
        <Text style={[styles.count, { color: model.quran ? GOLD.lo : palette.text }]} maxFontSizeMultiplier={1.2} testID="surah-seals-count">{formatNumber(n)}</Text>
        <Text style={[typeV2.body, { color: palette.secondary }]}>{t('surahSets.seals.sealedOf')}</Text>
      </View>
      {rows.map((row, r) => (
        <View key={r}>
          <View style={styles.cabinetRow}>
            {row.map((j) => {
              const { state, frac } = sealState(model, j);
              const pct = model.juz[j - 1].pages > 0 ? (model.juz[j - 1].memorized / model.juz[j - 1].pages) * 100 : 0;
              return (
                <Tap key={j} onPress={() => onOpen(j)} accessibilityRole="button" accessibilityLabel={state === 'gold' ? t('surahSets.seals.a11ySeal', { juz: formatNumber(j) }) : t('surahSets.seals.a11yOpen', { juz: formatNumber(j), pct: formatPercentage(pct) })} testID={`surah-seal-${j}`}>
                  <Seal juz={j} size={size} state={state === 'next' ? 'part' : state} frac={frac} />
                </Tap>
              );
            })}
          </View>
          <View style={[styles.plank, { backgroundColor: palette.fill }]} />
        </View>
      ))}
      <View style={styles.quran}>
        <QuranSeal size={96} on={model.quran} testID="surah-quran-seal" />
        <Text style={[typeV2.body, styles.strong, { color: model.quran ? GOLD.lo : palette.text }]}>{t('surahSets.seals.quran')}</Text>
        <Text style={[typeV2.meta, { color: palette.secondary }]}>{model.quran ? t('surahSets.seals.all') : t('surahSets.seals.toGo', { count: 30 - n })}</Text>
      </View>
      <View style={styles.block}>
        <Label text={t('surahSets.seals.badges')} />
        <View style={styles.badges}>
          {BADGES.map((at) => (
            <View key={at} style={styles.badge} testID={`surah-badge-${at}`}>
              <Seal juz={at} size={40} state={n >= at ? 'gold' : 'off'} />
              <Text style={[typeV2.meta, styles.center, { color: n >= at ? GOLD.lo : palette.secondary }]}>{names[at]}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function EditSheet({ visible, picks, model, onClose, onToggle }: { visible: boolean; picks: number[]; model: SurahSets; onClose: () => void; onToggle: (surah: number) => void }) {
  const { palette } = useTheme();
  const [q, setQ] = useState('');
  const picked = useMemo(() => new Set(picks), [picks]);
  const whole = useMemo(() => new Set(model.wholeSurahs), [model.wholeSurahs]);
  const groups = useMemo(() => {
    const out: { juz: number; surahs: number[] }[] = [];
    const seen = new Set<number>();
    for (let j = 1; j <= 30; j++) {
      const ss = [...new Set(juzAyahs(j).map((k) => Math.floor(k / 1000)))].filter((s) => !seen.has(s));
      ss.forEach((s) => seen.add(s));
      if (ss.length) out.push({ juz: j, surahs: ss });
    }
    return out;
  }, []);
  const match = (s: number) => !q.trim() || surahName(s).toLowerCase().includes(q.trim().toLowerCase()) || (getSurah(s)?.nameArabic ?? '').includes(q.trim()) || String(s) === q.trim();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('surahSets.edit.title')} right={{ label: t('surahSets.done'), onPress: onClose, strong: true }} scroll>
      <TextInput value={q} onChangeText={setQ} placeholder={t('surahSets.edit.search')} placeholderTextColor={palette.secondary} style={[styles.search, typeV2.body, { backgroundColor: palette.fill, color: palette.text }]} testID="surah-sets-search" />
      <Text style={[typeV2.meta, styles.intro, { color: palette.secondary }]}>{picks.length ? t('surahSets.edit.count', { count: picks.length }) : t('surahSets.edit.none')}</Text>
      {groups.map((g) => {
        const shown = g.surahs.filter(match);
        if (!shown.length) return null;
        return (
          <View key={g.juz}>
            <Text style={[typeV2.meta, styles.caps, styles.groupLabel, { color: palette.secondary }]}>{t('surahSets.edit.juz', { juz: formatNumber(g.juz) })}</Text>
            {shown.map((s) => {
              const card = model.cards.find((c) => c.surah === s);
              const known = !picked.has(s) && whole.has(s);
              const on = picked.has(s);
              return (
                <Tap key={s} onPress={() => (known ? undefined : onToggle(s))} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: known }} style={[styles.row, { borderTopColor: palette.separator }]} testID={`surah-pick-${s}`}>
                  <View style={styles.flex}>
                    <Text style={[typeV2.body, styles.strong, { color: palette.text }]}>{surahName(s)}</Text>
                    <Text style={[typeV2.meta, { color: known ? GOLD.lo : palette.secondary }]}>{known ? t('surahSets.edit.memorized') : t('surahSets.edit.pages', pageCount(card?.pages ?? surahLength(s)))}</Text>
                  </View>
                  <View style={[styles.tick, on ? { backgroundColor: palette.primary } : { borderColor: known ? 'transparent' : palette.secondary, borderWidth: 1.6 }]}>
                    {on ? <Text style={[styles.tickMark, { color: palette.onPrimary }]} allowFontScaling={false}>✓</Text> : known ? <Text style={[styles.tickMark, { color: GOLD.lo }]} allowFontScaling={false}>✓</Text> : null}
                  </View>
                </Tap>
              );
            })}
          </View>
        );
      })}
    </Sheet>
  );
}

function NextSheet({ visible, model, onClose, onStart }: { visible: boolean; model: SurahSets; onClose: () => void; onStart: (card: SurahCard) => void }) {
  const { palette } = useTheme();
  const best = [...model.sets].filter((s) => !s.done).sort((a, b) => a.left - b.left)[0];
  // The picks that seal a juz soonest first (SEAL-4).
  const sealing = new Set(model.nextSeal?.picks ?? []);
  const left = model.cards.filter((c) => !c.done).sort((a, b) => Number(sealing.has(b.surah)) - Number(sealing.has(a.surah)));
  return (
    <Sheet visible={visible} onClose={onClose} title={t('surahSets.next.title')} right={{ label: t('surahSets.done'), onPress: onClose, strong: true, testID: 'surah-sets-done-next' }} scroll>
      <View style={styles.hero}>
        <Text style={[typeV2.title, styles.center, { color: palette.text }]}>{t('surahSets.next.what')}</Text>
        {model.nextSeal || best ? (
          <Text style={[typeV2.body, styles.center, styles.strong, { color: palette.accentText }]} testID="surah-next-suggest">
            {model.nextSeal ? sealWords(model.nextSeal) : t('surahSets.next.closest', { juz: formatNumber(best!.juz), ...pageCount(best!.left) })}
          </Text>
        ) : null}
      </View>
      <View style={styles.nextGrid}>
        {left.map((c) => (
          <View key={c.surah} style={styles.nextCell}>
            <SurahCardView card={c} width={54} small active={c.surah === model.current?.surah} onPress={() => onStart(c)} testID={`surah-next-${c.surah}`} />
            <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1.3}>{t('surahSets.next.juz', { juz: formatNumber(c.juz[0]) })}</Text>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  strong: { fontWeight: '600' },
  caps: { fontWeight: '700', letterSpacing: 0.8 },
  hero: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, gap: 4 },
  bar: { alignSelf: 'stretch', height: 6, borderRadius: 3, marginTop: 10, marginHorizontal: 24, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  block: { paddingTop: 22, paddingHorizontal: M },
  label: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, gap: 12 },
  setHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12 },
  cards: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  shelf: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  shelfWords: { flex: 1, minWidth: 140 },
  buttonRow: { alignItems: 'center', paddingTop: 26, paddingHorizontal: 20 },
  switchRow: { alignItems: 'center', paddingTop: 14, paddingHorizontal: 20, minHeight: 44, justifyContent: 'center' },
  button: { minHeight: 46, paddingHorizontal: 24, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  setTop: { alignItems: 'center', paddingTop: 8, paddingHorizontal: 20, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: M, borderTopWidth: StyleSheet.hairlineWidth },
  add: { minHeight: 38, paddingHorizontal: 18, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  intro: { paddingHorizontal: M, paddingBottom: 12 },
  minis: { flexDirection: 'row', gap: 5 },
  count: { fontSize: 52, lineHeight: 58, fontWeight: '800', letterSpacing: -1 },
  cabinetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 10, paddingBottom: 8 },
  plank: { height: 3, marginHorizontal: 16, borderRadius: 2 },
  quran: { alignItems: 'center', paddingTop: 22, gap: 6 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 },
  badge: { width: '31%', alignItems: 'center', gap: 4 },
  search: { marginHorizontal: M, marginBottom: 8, minHeight: 38, borderRadius: 10, paddingHorizontal: 12 },
  groupLabel: { paddingHorizontal: M, paddingTop: 16, paddingBottom: 6 },
  tick: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tickMark: { fontSize: 14, fontWeight: '700' },
  nextGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14, paddingTop: 12 },
  nextCell: { width: 64, alignItems: 'center', gap: 4 },
});
