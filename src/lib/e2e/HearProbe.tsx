// Throwaway: can this phone start in the middle of an MP3 on the beat, and stop there? Reads its own sound.
import React, { useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useTheme } from '../../context/ThemeContext';
import { Tap } from '../../components/v2/Tap';
import { setAudioMode } from '../audioFocus';

const URI = `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8787/tones.mp3`;
const STARTS = [0, 2.05, 5.55, 9.05, 17.05, 26.05];
const LENGTH = 1.5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Cycles a sample: zero crossings, their first and last placed between samples. */
function cps(f: number[]): number {
  const at: number[] = [];
  for (let i = 1; i < f.length; i++) if (f[i - 1] < 0 && f[i] >= 0) at.push(i - 1 + f[i - 1] / (f[i - 1] - f[i]));
  return at.length > 2 ? (at.length - 1) / (at[at.length - 1] - at[0]) : 0;
}

async function one(t: number, note: (s: string) => void, sampling: boolean): Promise<void> {
  const p: AudioPlayer = createAudioPlayer({ uri: URI }, { updateInterval: 25, keepAudioSessionActive: true });
  const got: string[] = [];
  let finished = 0;
  let begun = 0;
  const subs = [
    p.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) finished = Date.now();
    }),
    p.addListener('audioSampleUpdate', (d) => {
      if (begun && got.length < 6 && d.channels[0]) got.push(`${((Date.now() - begun) / 1000).toFixed(2)}s:${cps(d.channels[0].frames).toFixed(5)}/${d.channels[0].frames.length}`);
    }),
  ];
  try {
    const asked = Date.now();
    if (sampling) p.setAudioSamplingEnabled(true);
    for (let i = 0; i < 400 && !p.isLoaded; i++) await sleep(20);
    const loaded = Date.now() - asked;
    await p.seekTo(t, 0, 0);
    const after = p.currentTime;
    begun = Date.now();
    p.play();
    let first = 0;
    let moved = 0;
    for (let i = 0; i < 400; i++) {
      await sleep(10);
      const c = p.currentTime;
      if (!moved && Math.abs(c - after) > 0.005 && p.playing) {
        moved = Date.now() - begun;
        first = c;
      }
      if (c >= t + LENGTH) break;
      if (finished) break;
    }
    p.pause();
    const wall = (Date.now() - begun) / 1000;
    note(`t=${t} loaded ${loaded}ms, at ${after.toFixed(3)} after seek, first moved to ${first.toFixed(3)} at ${moved}ms, paused at ${p.currentTime.toFixed(3)} (wanted ${(t + LENGTH).toFixed(2)}) after ${wall.toFixed(2)}s, dur ${p.duration.toFixed(2)}`);
    if (got.length) note(`   sound ${got.join(' ')}`);
  } finally {
    subs.forEach((s) => s.remove());
    p.remove();
  }
}

export function HearProbe() {
  const { palette } = useTheme();
  const [lines, setLines] = useState<string[]>([]);
  const [state, setState] = useState('idle');
  const note = (s: string) => {
    // eslint-disable-next-line no-console
    console.log(`[e2e] hear ${s}`);
    setLines((l) => [...l, s]);
  };
  const go = async () => {
    setState('running');
    try {
      await setAudioMode(false);
      for (const t of STARTS) await one(t, note, false);
      note('with the sound read:');
      for (const t of [2.05, 9.05, 26.05]) await one(t, note, true);
    } catch (e) {
      note(`failed: ${String(e)}`);
    }
    setState('done');
  };
  return (
    <View style={{ padding: 8 }}>
      <Tap onPress={() => void go()} accessibilityRole="button" testID="hear-go" style={{ padding: 8 }}>
        <Text style={{ color: palette.text }} allowFontScaling={false}>Go</Text>
      </Tap>
      <Text style={{ color: palette.text }} allowFontScaling={false} testID="hear-state">{`hear ${state}`}</Text>
      <ScrollView>
        {lines.map((l, i) => (
          <Text key={i} allowFontScaling={false} selectable style={{ color: palette.text, fontSize: 8, lineHeight: 10 }}>{l}</Text>
        ))}
      </ScrollView>
    </View>
  );
}
