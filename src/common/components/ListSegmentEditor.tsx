// src/features/articles/components/ListSegmentEditor.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

type ListSegmentEditorProps = {
  initialItems?: { topic: string; text: string }[];
  onChange: (updatedItems: { topic: string; text: string }[]) => void;
};

const ListSegmentEditor: React.FC<ListSegmentEditorProps> = ({ initialItems = [], onChange }) => {
  const [items, setItems] = useState<{ topic: string; text: string }[]>(initialItems);
  const [topicValue, setTopicValue] = useState('');
  const [textValue, setTextValue] = useState('');

  const handleAddItem = () => {
    if (!topicValue.trim() && !textValue.trim()) return;
    const newItem = { topic: topicValue.trim(), text: textValue.trim() };
    const updated = [...items, newItem];
    setItems(updated);
    onChange(updated);
    setTopicValue('');
    setTextValue('');
  };

  const handleRemoveItem = (index: number) => {
    const updated = [...items];
    updated.splice(index, 1);
    setItems(updated);
    onChange(updated);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>List Items</Text>
      {items.map((item, index) => (
        <View key={index} style={styles.itemRow}>
          <Text style={styles.itemNumber}>{index + 1}.</Text>
          <View style={styles.textBlock}>
            {/* Topic and text side by side with a dash or any separator you prefer */}
            <View style={styles.topicRow}>
              <Text style={styles.itemTopic}>{item.topic}</Text>
              <Text style={styles.itemText}> – {item.text}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => handleRemoveItem(index)} style={styles.removeButton}>
            <Text style={styles.removeButtonText}>Remove</Text>
          </TouchableOpacity>
        </View>
      ))}
      <View style={styles.inputGroup}>
        <TextInput
          style={styles.input}
          placeholder="Enter item topic (bold)"
          value={topicValue}
          onChangeText={setTopicValue}
        />
        <TextInput
          style={[styles.input, { marginTop: 6 }]}
          placeholder="Enter item text (gray)"
          value={textValue}
          onChangeText={setTextValue}
          multiline
        />
      </View>
      <TouchableOpacity onPress={handleAddItem} style={styles.addButton}>
        <Text style={styles.addButtonText}>ADD</Text>
      </TouchableOpacity>
    </View>
  );
};

export default ListSegmentEditor;

const styles = StyleSheet.create({
  container: {
    marginVertical: 16,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Poppins_700Bold',
    marginBottom: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  itemNumber: {
    fontFamily: 'Poppins_700Bold',
    marginRight: 6,
    fontSize: 16,
    marginTop: 2,
  },
  textBlock: {
    flex: 1,
  },
  topicRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  itemTopic: {
    fontFamily: 'Poppins_700Bold',
    fontSize: 15,
    color: '#333',
  },
  itemText: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 15,
    color: '#666',
    marginLeft: 4,
  },
  removeButton: {
    marginLeft: 6,
  },
  removeButtonText: {
    color: 'red',
  },
  inputGroup: {
    marginTop: 10,
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    fontFamily: 'Poppins_400Regular',
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    color: '#333',
    borderRadius: 6,
  },
  addButton: {
    backgroundColor: '#000',
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontFamily: 'Poppins_500Medium',
    fontSize: 14,
  },
});
