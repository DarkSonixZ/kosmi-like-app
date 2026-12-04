import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RoomsService } from './rooms.service';

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/rooms',
  transports: ['websocket', 'polling'],
})
export class RoomsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private socketToParticipant = new Map<string, { roomId: string; participantId: string }>();

  constructor(private readonly roomsService: RoomsService) {}

  handleConnection(client: Socket) {
    console.log('Cliente conectado:', client.id);
  }

  handleDisconnect(client: Socket) {
    const info = this.socketToParticipant.get(client.id);
    if (info) {
      const room = this.roomsService.leaveRoom(info.roomId, info.participantId);
      if (room) {
        this.server.to(info.roomId).emit('participants:update', this.roomsService.getParticipants(info.roomId));
      }
      this.socketToParticipant.delete(client.id);
    }
    console.log('Cliente desconectado:', client.id);
  }

  @SubscribeMessage('room:create')
  handleCreate(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { name: string; isPrivate?: boolean },
  ) {
    console.log('Creando sala:', data);
    const room = this.roomsService.createRoom(data.name || 'Anfitrión', data.isPrivate || false, client.id);
    const host = Array.from(room.participants.values())[0];

    client.join(room.id);
    this.socketToParticipant.set(client.id, { roomId: room.id, participantId: host.id });

    client.emit('room:created', {
      roomId: room.id,
      code: room.code,
      isHost: true,
    });

    this.server.to(room.id).emit('participants:update', this.roomsService.getParticipants(room.id));
    console.log('Sala creada:', room.code);
  }

  @SubscribeMessage('room:join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { code: string; name: string },
  ) {
    console.log('Intentando unirse:', data);
    const result = this.roomsService.joinRoom(data.code, data.name || 'Invitado', client.id);

    if ('error' in result) {
      client.emit('room:error', { message: result.error });
      return;
    }

    const { room, participant } = result;
    client.join(room.id);
    this.socketToParticipant.set(client.id, { roomId: room.id, participantId: participant.id });

    client.emit('room:joined', {
      roomId: room.id,
      code: room.code,
      isHost: false,
    });

    this.server.to(room.id).emit('participants:update', this.roomsService.getParticipants(room.id));
  }
}
