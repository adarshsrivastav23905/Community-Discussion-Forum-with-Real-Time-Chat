import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { ChatModule } from './chat/chat.module';
import { CommentsModule } from './comments/comments.module';
import { CommonModule } from './common/common.module';
import { FilesModule } from './files/files.module';
import { HealthModule } from './health/health.module';
import { JobsModule } from './jobs/jobs.module';
import { ModerationModule } from './moderation/moderation.module';
import { NotifyModule } from './notify/notify.module';
import { PostsModule } from './posts/posts.module';
import { SearchModule } from './search/search.module';
import { UsersModule } from './users/users.module';
import { VotesModule } from './votes/votes.module';

@Module({
  imports: [
    CommonModule, AuthModule, NotifyModule, SearchModule, ModerationModule,
    UsersModule, CategoriesModule, PostsModule, CommentsModule, VotesModule,
    ChatModule, FilesModule, JobsModule, HealthModule,
  ],
})
export class AppModule {}
