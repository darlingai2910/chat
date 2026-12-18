export type Sender = 'ommi' | 'supi';

export interface Message {
  id: string;
  room_id: string;
  sender: Sender;
  content: string;
  mood: string;
  created_at: string;
}

export interface Petition {
  id: string;
  room_id: string;
  content: string;
  emoji: string;
  sort_order: number;
  created_by: Sender;
  created_at: string;
  updated_at: string;
}

export interface Memory {
  id: string;
  room_id: string;
  title: string;
  note: string;
  memory_date: string;
  emoji: string;
  created_at: string;
}

export type StorageMode = 'supabase' | 'postgres' | 'redis' | 'sqlite' | 'ephemeral';

export interface RoomData {
  messages: Message[];
  petitions: Petition[];
  memories: Memory[];
  loveCount: number;
  storageMode: StorageMode;
  realtimeMode: 'supabase' | 'sse' | 'poll';
  roomId: string;
}

export interface RealtimeEvent {
  type: 'messages_changed' | 'petitions_changed' | 'memories_changed' | 'love_burst';
  sender?: Sender | 'us';
  timestamp: string;
}
