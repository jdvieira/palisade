import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { IsArray, IsBoolean, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CurrentUser } from "../auth/current-user.decorator";
import { MinRole } from "../auth/min-role.decorator";
import type { AuthUser } from "../auth/auth-user";
import { SteamAccountsService } from "./steam-accounts.service";

class ReloginBody {
  @IsString() @MinLength(1) password!: string;
  @IsOptional() @IsString() @MaxLength(16) guardCode?: string;
}

class AddBody extends ReloginBody {
  @IsString() @MaxLength(60) label!: string;
  @IsString() @MinLength(1) @MaxLength(64) username!: string;
}

class SharingBody {
  @IsBoolean() all!: boolean;
  @IsArray() @IsString({ each: true }) userIds!: string[];
}

/** Any signed-in user may add a Steam account they own; the service checks ownership. */
@MinRole("viewer")
@Controller("steam-accounts")
export class SteamAccountsController {
  constructor(private readonly accounts: SteamAccountsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.accounts.list(user);
  }

  @Get("share-targets")
  shareTargets(@CurrentUser() user: AuthUser) {
    return this.accounts.shareTargets(user);
  }

  @Post()
  add(@CurrentUser() user: AuthUser, @Body() body: AddBody) {
    return this.accounts.add(user, body);
  }

  @Post(":id/login")
  relogin(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: ReloginBody) {
    return this.accounts.relogin(user, id, body);
  }

  @Patch(":id/sharing")
  setSharing(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: SharingBody) {
    return this.accounts.setSharing(user, id, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.accounts.remove(user, id);
  }
}
