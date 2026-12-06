import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { RoleGuard } from '../auth/guards';
import { DigestService } from './digest.service';

@Controller('jobs')
@UseGuards(RoleGuard('ADMIN'))
export class JobsController {
  constructor(private jobs: DigestService) {}

  @Get()
  status() {
    return this.jobs.status();
  }

  @Post('digest/run')
  runDigest() {
    return this.jobs.triggerDigest();
  }

  @Post('triage/run')
  runTriage() {
    return this.jobs.triggerTriage();
  }
}
