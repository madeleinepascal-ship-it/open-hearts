import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  StatusBar,
  Platform,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

const { width, height } = Dimensions.get('window');

const STORAGE_KEY = 'open_heart_data';

const RINGS = {
  words: { label: 'words', sub: 'text · dm · message', target: 5, index: 0 },
  talk:  { label: 'talk',  sub: 'call · facetime · voice', target: 3, index: 1 },
  hang:  { label: 'hang',  sub: 'in person · face to face', target: 2, index: 2 },
};

const TOASTS = {
  words: ['sent.', 'noted.', 'that counts.'],
  talk:  ['heard.', 'real talk.', 'felt.'],
  hang:  ['there.', 'present.', 'in person.'],
};

const RING_COLORS = ['#FFFFFF', '#888888', '#444444'];

const HEART_SIZE = Math.min(width * 0.78, 310);
const C = HEART_SIZE / 2; // center

// Returns an SVG heart path centered at (0,0) with given scale factor
// Scale 1 = fits ~HEART_SIZE viewBox
function heartPath(scale) {
  const s = scale * C * 0.85;
  return [
    `M 0 ${-s * 0.25}`,
    `C ${s * 0.1} ${-s * 0.55}, ${s * 0.7} ${-s * 0.55}, ${s * 0.7} ${-s * 0.1}`,
    `C ${s * 0.7} ${s * 0.25}, ${s * 0.35} ${s * 0.55}, 0 ${s * 0.85}`,
    `C ${-s * 0.35} ${s * 0.55}, ${-s * 0.7} ${s * 0.25}, ${-s * 0.7} ${-s * 0.1}`,
    `C ${-s * 0.7} ${-s * 0.55}, ${-s * 0.1} ${-s * 0.55}, 0 ${-s * 0.25}`,
    'Z',
  ].join(' ');
}

const RING_SCALES = [1.0, 0.65, 0.35];
const RING_KEYS = ['words', 'talk', 'hang'];

function strokeForCount(count, target) {
  const progress = Math.min(count / target, 1);
  return 1.5 + progress * 12.5;
}

export default function App() {
  const [counts, setCounts] = useState({ words: 0, talk: 0, hang: 0 });
  const [toast, setToast] = useState(null);
  const [strokeWidths, setStrokeWidths] = useState({ words: 1.5, talk: 1.5, hang: 1.5 });
  const [glowValues, setGlowValues] = useState({ words: 0, talk: 0, hang: 0 });

  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimeout = useRef(null);

  const strokeAnims = useRef({
    words: new Animated.Value(1.5),
    talk:  new Animated.Value(1.5),
    hang:  new Animated.Value(1.5),
  }).current;

  const rippleScale = useRef(new Animated.Value(0)).current;
  const rippleOpacity = useRef(new Animated.Value(0)).current;

  const glowAnim = useRef({
    words: new Animated.Value(0),
    talk:  new Animated.Value(0),
    hang:  new Animated.Value(0),
  }).current;

  const glowLoops = useRef({});
  const countsRef = useRef(counts);

  useEffect(() => { countsRef.current = counts; }, [counts]);

  // Sync stroke anim listeners → state for SVG rendering
  useEffect(() => {
    const listeners = {};
    RING_KEYS.forEach(k => {
      listeners[k] = strokeAnims[k].addListener(({ value }) =>
        setStrokeWidths(prev => ({ ...prev, [k]: value }))
      );
    });
    return () => RING_KEYS.forEach(k => strokeAnims[k].removeListener(listeners[k]));
  }, []);

  // Sync glow anim listeners → state
  useEffect(() => {
    const listeners = {};
    RING_KEYS.forEach(k => {
      listeners[k] = glowAnim[k].addListener(({ value }) =>
        setGlowValues(prev => ({ ...prev, [k]: value }))
      );
    });
    return () => RING_KEYS.forEach(k => glowAnim[k].removeListener(listeners[k]));
  }, []);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const { date, counts: saved } = JSON.parse(raw);
      const today = new Date().toDateString();
      if (date === today) {
        setCounts(saved);
        RING_KEYS.forEach(k => {
          const sw = strokeForCount(saved[k], RINGS[k].target);
          strokeAnims[k].setValue(sw);
          if (saved[k] >= RINGS[k].target) startGlow(k);
        });
      }
    } catch (_) {}
  }

  async function saveData(newCounts) {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
        date: new Date().toDateString(),
        counts: newCounts,
      }));
    } catch (_) {}
  }

  function startGlow(key) {
    if (glowLoops.current[key]) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim[key], { toValue: 1, duration: 1400, useNativeDriver: false }),
        Animated.timing(glowAnim[key], { toValue: 0, duration: 1400, useNativeDriver: false }),
      ])
    );
    glowLoops.current[key] = loop;
    loop.start();
  }

  function showToast(key) {
    const msgs = TOASTS[key];
    const msg = msgs[Math.floor(Math.random() * msgs.length)];
    setToast(msg);
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    toastOpacity.setValue(0);
    Animated.timing(toastOpacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    toastTimeout.current = setTimeout(() => {
      Animated.timing(toastOpacity, { toValue: 0, duration: 400, useNativeDriver: true }).start(() => setToast(null));
    }, 1600);
  }

  function fireRipple() {
    rippleScale.setValue(0);
    rippleOpacity.setValue(0.5);
    Animated.parallel([
      Animated.spring(rippleScale, { toValue: 1, friction: 4, tension: 40, useNativeDriver: true }),
      Animated.timing(rippleOpacity, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]).start();
  }

  const handleTap = useCallback(async (key) => {
    try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch (_) {}

    setCounts(prev => {
      const next = { ...prev, [key]: prev[key] + 1 };
      const sw = strokeForCount(next[key], RINGS[key].target);

      Animated.spring(strokeAnims[key], {
        toValue: sw,
        friction: 5,
        tension: 80,
        useNativeDriver: false,
      }).start();

      if (next[key] >= RINGS[key].target && prev[key] < RINGS[key].target) {
        startGlow(key);
      }

      saveData(next);
      return next;
    });

    showToast(key);
    fireRipple();
  }, []);

  const heartPaths = RING_SCALES.map(s => heartPath(s));

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      <Text style={styles.title}>OPEN HEART</Text>

      <View style={styles.heartWrapper}>
        {/* Ripple */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ripple,
            {
              transform: [{ scale: rippleScale.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1.5] }) }],
              opacity: rippleOpacity,
            },
          ]}
        />

        <Svg
          width={HEART_SIZE}
          height={HEART_SIZE}
          viewBox={`${-C} ${-C} ${HEART_SIZE} ${HEART_SIZE}`}
          style={styles.svg}
        >
          {RING_KEYS.map((key, i) => {
            const done = counts[key] >= RINGS[key].target;
            const sw = strokeWidths[key];
            const gv = glowValues[key];
            const color = RING_COLORS[i];

            return (
              <React.Fragment key={key}>
                {done && (
                  <Path
                    d={heartPaths[i]}
                    fill="none"
                    stroke={color}
                    strokeWidth={sw + 8}
                    opacity={0.12 + gv * 0.18}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                <Path
                  d={heartPaths[i]}
                  fill="none"
                  stroke={color}
                  strokeWidth={sw}
                  opacity={done ? 1 : 0.85}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </React.Fragment>
            );
          })}
        </Svg>

        {/* Tap zones layered outer→inner so inner takes priority */}
        {[...RING_KEYS].reverse().map((key, ri) => {
          const i = RING_KEYS.length - 1 - ri;
          const scale = RING_SCALES[i];
          const zoneSz = HEART_SIZE * scale * 0.88;
          const offset = (HEART_SIZE - zoneSz) / 2;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.tapZone, { width: zoneSz, height: zoneSz, top: offset, left: offset }]}
              onPress={() => handleTap(key)}
              activeOpacity={1}
            />
          );
        })}
      </View>

      {/* Toast */}
      {toast ? (
        <Animated.Text style={[styles.toast, { opacity: toastOpacity }]}>
          {toast}
        </Animated.Text>
      ) : (
        <View style={styles.toastPlaceholder} />
      )}

      {/* Labels */}
      <View style={styles.labelsRow}>
        {RING_KEYS.map((key, i) => {
          const ring = RINGS[key];
          const count = counts[key];
          const done = count >= ring.target;
          return (
            <TouchableOpacity
              key={key}
              style={styles.labelCol}
              onPress={() => handleTap(key)}
              activeOpacity={0.7}
            >
              <View style={styles.dotRow}>
                <View style={[styles.dot, { backgroundColor: RING_COLORS[i] }]} />
                <Text style={styles.labelText}>{ring.label}</Text>
              </View>
              <Text style={styles.subText}>{ring.sub}</Text>
              <Text style={[styles.countText, done && styles.countDone]}>{count}</Text>
              {done && <Text style={styles.openText}>open</Text>}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 64 : 48,
    paddingBottom: 52,
  },
  title: {
    fontSize: 10,
    letterSpacing: 3.5,
    color: '#FFFFFF',
    opacity: 0.12,
    textAlign: 'center',
  },
  heartWrapper: {
    width: HEART_SIZE,
    height: HEART_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  svg: {
    position: 'absolute',
  },
  ripple: {
    position: 'absolute',
    width: HEART_SIZE,
    height: HEART_SIZE,
    borderRadius: HEART_SIZE / 2,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  tapZone: {
    position: 'absolute',
    backgroundColor: 'transparent',
  },
  toast: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.55,
    letterSpacing: 0.8,
    textAlign: 'center',
    height: 20,
  },
  toastPlaceholder: {
    height: 20,
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '88%',
  },
  labelCol: {
    alignItems: 'center',
    flex: 1,
  },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: 5,
  },
  labelText: {
    color: '#FFFFFF',
    fontSize: 13,
    letterSpacing: 0.3,
  },
  subText: {
    color: '#444444',
    fontSize: 8.5,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  countText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '200',
    opacity: 0.8,
  },
  countDone: {
    opacity: 1,
  },
  openText: {
    color: '#FFFFFF',
    fontSize: 9,
    opacity: 0.45,
    letterSpacing: 1.8,
    marginTop: 3,
  },
});
