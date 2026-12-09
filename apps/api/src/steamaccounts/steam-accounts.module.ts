import { Module } from "@nestjs/common";
import { SteamAccountsController } from "./steam-accounts.controller";
import { SteamAccountsService } from "./steam-accounts.service";

@Module({
  controllers: [SteamAccountsController],
  providers: [SteamAccountsService],
  exports: [SteamAccountsService],
})
export class SteamAccountsModule {}
