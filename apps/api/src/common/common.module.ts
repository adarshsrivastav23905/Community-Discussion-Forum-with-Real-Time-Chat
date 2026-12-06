import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { redisProvider, REDIS } from './redis';

@Global()
@Module({ providers: [PrismaService, redisProvider], exports: [PrismaService, REDIS] })
export class CommonModule {}
