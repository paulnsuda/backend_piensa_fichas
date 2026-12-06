import { Module } from '@nestjs/common';
import { CosteoService } from './costeo.service';

@Module({
  providers: [CosteoService],
  exports: [CosteoService],
})
export class CosteoModule {}
