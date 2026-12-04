import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

export interface Participant {
  id: string;
  name: string;
  isHost: boolean;
  socketId: string;
}

export interface Room {
  id: string;
  code: string;
  isPrivate: boolean;
  hostId: string;
  participants: Map<string, Participant>;
  createdAt: Date;
}

@Injectable()
export class RoomsService {
  private rooms = new Map<string, Room>();
  private codeToRoomId = new Map<string, string>();

  private generateCode(): string {
    return randomBytes(3).toString('hex').toUpperCase();
  }

  createRoom(hostName: string, isPrivate: boolean, socketId: string): Room {
    const id = randomBytes(8).toString('hex');
    const code = this.generateCode();
    const hostId = randomBytes(8).toString('hex');

    const room: Room = {
      id,
      code,
      isPrivate,
      hostId,
      participants: new Map(),
      createdAt: new Date(),
    };

    room.participants.set(hostId, {
      id: hostId,
      name: hostName,
      isHost: true,
      socketId,
    });

    this.rooms.set(id, room);
    this.codeToRoomId.set(code, id);
    return room;
  }

  joinRoom(code: string, name: string, socketId: string): { room: Room; participant: Participant } | { error: string } {
    const roomId = this.codeToRoomId.get(code.toUpperCase());
    if (!roomId) return { error: 'Sala no encontrada' };

    const room = this.rooms.get(roomId);
    if (!room) return { error: 'Sala no encontrada' };
    if (room.participants.size >= 10) return { error: 'Sala llena (máximo 10)' };

    const participantId = randomBytes(8).toString('hex');
    const participant: Participant = {
      id: participantId,
      name,
      isHost: false,
      socketId,
    };

    room.participants.set(participantId, participant);
    return { room, participant };
  }

  leaveRoom(roomId: string, participantId: string): Room | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    room.participants.delete(participantId);

    if (room.participants.size === 0) {
      this.rooms.delete(roomId);
      this.codeToRoomId.delete(room.code);
      return null;
    }

    if (participantId === room.hostId) {
      const newHost = room.participants.values().next().value;
      if (newHost) {
        newHost.isHost = true;
        room.hostId = newHost.id;
      }
    }

    return room;
  }

  getParticipants(roomId: string): Participant[] {
    const room = this.rooms.get(roomId);
    if (!room) return [];
    return Array.from(room.participants.values());
  }

  getRoomByCode(code: string): Room | undefined {
    const roomId = this.codeToRoomId.get(code.toUpperCase());
    return roomId ? this.rooms.get(roomId) : undefined;
  }
}
