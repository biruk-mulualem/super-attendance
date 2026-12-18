import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';

type Props = {
  placeholder?: string;
  onSubmit?: (text: string) => void;
};

export default function CommentBox({ placeholder = 'Write a comment...', onSubmit }: Props) {
  const [text, setText] = useState('');

  const handleSubmit = () => {
    if (!text.trim()) {
      Alert.alert('Empty', 'Please write something first.');
      return;
    }
    onSubmit?.(text.trim());
    setText('');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Comment</Text>
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor="#999"
        multiline
        value={text}
        onChangeText={setText}
      />
      <TouchableOpacity style={styles.button} onPress={handleSubmit}>
        <Text style={styles.buttonText}>Submit</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 12 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10,
    padding: 12, minHeight: 80, textAlignVertical: 'top',
    backgroundColor: '#f9fafb', color: '#111827',
  },
  button: {
    marginTop: 10, backgroundColor: '#2563eb', borderRadius: 10,
    paddingVertical: 12, alignItems: 'center',
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});