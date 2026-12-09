import { Module } from '@nestjs/common';
import {
  PublicCatalogController,
  StaffCatalogController,
} from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { InventoryService } from './inventory.service.js';

@Module({
  controllers: [PublicCatalogController, StaffCatalogController],
  providers: [CatalogService, InventoryService],
  exports: [CatalogService, InventoryService],
})
export class CatalogModule {}
