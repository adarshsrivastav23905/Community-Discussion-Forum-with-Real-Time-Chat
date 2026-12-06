import { Module } from '@nestjs/common';
import { CategoriesController, TagsController } from './categories.controller';

@Module({ controllers: [CategoriesController, TagsController] })
export class CategoriesModule {}
