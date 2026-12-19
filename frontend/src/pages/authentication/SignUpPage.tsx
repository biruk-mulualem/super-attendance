import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StatusBar,
  Keyboard,
  TouchableWithoutFeedback,
  Image,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { submitSignupRequest } from '../../services/authService';

type Props = {
  onBack: () => void;
  onSubmitted?: () => void;
};

export default function SignUpPage({ onBack, onSubmitted }: Props) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState<'name' | 'phone' | null>(null);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission denied', 'Photo library permission is required.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]?.uri) setPhoto(res.assets[0].uri);
  };

  const capturePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission denied', 'Camera permission is required.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      quality: 0.6,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]?.uri) setPhoto(res.assets[0].uri);
  };

  const handleSubmit = async () => {
    console.log('SUBMIT photo state:', photo);
    Keyboard.dismiss();

    if (!name.trim() || !phone.trim()) {
        console.log('SUBMIT photo state:', photo);
      Alert.alert('Missing fields', 'Please enter your full name and phone number.');
      return;
    }

    setLoading(true);
    const res = await submitSignupRequest({
      name: name.trim(),
      phone: phone.trim(),
      photoUri: photo ?? undefined,
    });
    setLoading(false);

    if (!res.ok) {
      Alert.alert('Request failed', res.error || 'Could not submit sign-up request.');
      return;
    }

    Alert.alert(
      'Request submitted',
      'Your sign-up request has been sent to the administrator.\n\nYou will be able to log in once it is approved.',
      [
        {
          text: 'OK',
          onPress: () => {
            onSubmitted?.();
            onBack();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>
              Fill in your details. An admin will review and approve your
              request.
            </Text>

            {/* Photo picker */}
            <View style={styles.avatarSection}>
              {photo ? (
                <Image source={{ uri: photo }} style={styles.avatarPreview} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Ionicons name="person-outline" size={32} color="#2563eb" />
                </View>
              )}

              <View style={styles.avatarActions}>
                <TouchableOpacity style={styles.avatarChip} onPress={pickPhoto}>
                  <Ionicons name="image-outline" size={14} color="#2563eb" />
                  <Text style={styles.avatarChipText}>Library</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.avatarChip} onPress={capturePhoto}>
                  <Ionicons name="camera-outline" size={14} color="#2563eb" />
                  <Text style={styles.avatarChipText}>Camera</Text>
                </TouchableOpacity>
                {photo && (
                  <TouchableOpacity
                    style={styles.avatarChip}
                    onPress={() => setPhoto(null)}
                  >
                    <Ionicons name="trash-outline" size={14} color="#dc2626" />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <Text style={styles.label}>Full Name</Text>
            <View
              style={[
                styles.inputWrap,
                focused === 'name' && styles.inputWrapFocused,
              ]}
            >
              <Ionicons
                name="person-outline"
                size={18}
                color={focused === 'name' ? '#2563eb' : '#9ca3af'}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="e.g. Abebe Kebede"
                placeholderTextColor="#9ca3af"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                autoCorrect={false}
                onFocus={() => setFocused('name')}
                onBlur={() => setFocused(null)}
                returnKeyType="next"
              />
            </View>

            <Text style={styles.label}>Phone Number</Text>
            <View
              style={[
                styles.inputWrap,
                focused === 'phone' && styles.inputWrapFocused,
              ]}
            >
              <Ionicons
                name="call-outline"
                size={18}
                color={focused === 'phone' ? '#2563eb' : '#9ca3af'}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="0911000001"
                placeholderTextColor="#9ca3af"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                autoCapitalize="none"
                autoCorrect={false}
                onFocus={() => setFocused('phone')}
                onBlur={() => setFocused(null)}
                returnKeyType="done"
              />
            </View>

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Text style={styles.buttonText}>Send Request</Text>
                  <Ionicons name="send" size={16} color="#fff" />
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                Keyboard.dismiss();
                onBack();
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="chevron-back" size={16} color="#2563eb" />
              <Text style={styles.backButtonText}>Back to Login</Text>
            </TouchableOpacity>

            <Text style={styles.footNote}>
              Your account will be created after the admin approves your
              request. You will be assigned a default password.
            </Text>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 32,
  },

  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 22,
    lineHeight: 19,
  },

  // Avatar picker
  avatarSection: {
    alignItems: 'center',
    marginBottom: 18,
  },
  avatarPreview: {
    width: 84,
    height: 84,
    borderRadius: 42,
    marginBottom: 10,
  },
  avatarPlaceholder: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarActions: {
    flexDirection: 'row',
    gap: 8,
  },
  avatarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  avatarChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
  },

  // Inputs
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 6,
    marginTop: 10,
    letterSpacing: 0.2,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    backgroundColor: '#f9fafb',
    paddingHorizontal: 12,
    minHeight: 48,
  },
  inputWrapFocused: {
    borderColor: '#2563eb',
    backgroundColor: '#ffffff',
  },
  inputIcon: { marginRight: 8 },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
    paddingVertical: 10,
  },

  // Primary button
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 15,
    marginTop: 24,
    shadowColor: '#2563eb',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },

  // Back-to-login link
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 14,
    paddingVertical: 10,
  },
  backButtonText: {
    color: '#2563eb',
    fontSize: 14,
    fontWeight: '700',
  },

  footNote: {
    marginTop: 10,
    fontSize: 11,
    color: '#9ca3af',
    textAlign: 'center',
    lineHeight: 16,
  },
});