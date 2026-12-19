import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

const { width } = Dimensions.get('window');
const BAR_WIDTH = width * 0.62;

type Props = {
  visible: boolean;
  onDone?: () => void;
};

export default function LoadingScreen({ visible, onDone }: Props) {
  const opacity = useRef(new Animated.Value(1)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const id = progress.addListener(({ value }) => {
      setPercent(Math.round(value * 100));
    });
    return () => progress.removeListener(id);
  }, [progress]);

  useEffect(() => {
    if (!visible) return;

    const run = Animated.timing(progress, {
      toValue: 1,
      duration: 1600,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    });

    run.start(({ finished }) => {
      if (!finished) return;
      setTimeout(() => {
        Animated.timing(opacity, {
          toValue: 0,
          duration: 420,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }).start(({ finished: f2 }) => {
          if (f2) onDone?.();
        });
      }, 250);
    });

    return () => {
      run.stop();
    };
  }, [visible, progress, opacity, onDone]);

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, BAR_WIDTH],
  });

  return (
    <Animated.View style={[styles.container, { opacity }]} pointerEvents="auto">
      <StatusBar style="light" />

      <Text style={styles.title}>Super Attendance</Text>
      <Text style={styles.subtitle}>Super Double "T" General Trading PLC</Text>

      <View style={styles.barWrap}>
        <View style={styles.barTrack}>
          <Animated.View style={[styles.barFill, { width: barWidth }]} />
        </View>
        <Text style={styles.percentText}>{percent}%</Text>
        <Text style={styles.statusText}>
          {percent < 100 ? 'Preparing your workspace…' : 'Ready'}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    zIndex: 9999,
  },
  title: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  barWrap: {
    alignItems: 'center',
    width: '100%',
    marginTop: 40,
  },
  barTrack: {
    width: BAR_WIDTH,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ffffff',
  },
  percentText: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '800',
    marginTop: 16,
    fontVariant: ['tabular-nums'],
  },
  statusText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    letterSpacing: 0.3,
  },
});