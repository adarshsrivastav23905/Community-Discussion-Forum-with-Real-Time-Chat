import { Module } from '@nestjs/common';
import { ModerationModule } from '../moderation/moderation.module';
import { VotesModule } from '../votes/votes.module';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({ imports: [ModerationModule, VotesModule], controllers: [PostsController], providers: [PostsService] })
export class PostsModule {}
