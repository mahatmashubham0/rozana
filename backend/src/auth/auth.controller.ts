import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
  Param,
  ParseUUIDPipe,
  Query,
  Logger,
  HttpCode,
  ConflictException,
  ServiceUnavailableException,
  BadRequestException,
} from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiOkResponse,
  ApiResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { Accounts } from "./services/accounts.service";
import { EmailDto, LoginDto, RegisterDto, ResetDto } from "./dto";
import { Sessions, AuthRequest } from "./services/sessions.service";
import { GoogleLogin } from "./services/google.service";
import { googleReady, recoveryEnabled, webOrigin } from "../config";
import { OnboardingService } from "../onboarding/onboarding.service";

@ApiTags("Authentication")
@ApiResponse({
  status: 400,
  description: "Invalid data or an expired recovery link.",
})
@ApiResponse({
  status: 401,
  description: "Invalid credentials or expired session.",
})
@ApiResponse({ status: 403, description: "Untrusted request origin." })
@ApiResponse({ status: 429, description: "Too many requests." })
@Controller("auth")
export class AuthController {
  constructor(
    private accounts: Accounts,
    private sessions: Sessions,
    private google: GoogleLogin,
    private workspaces: OnboardingService,
  ) {}

  @Get("options") options() {
    return { google: googleReady, passwordRecovery: recoveryEnabled };
  }

  @Post("register")
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async register(
    @Body() body: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    (await this.accounts.register(body, req.get("user-agent")))(res);
    return { redirect: "/continue" };
  }

  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body() body: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    (await this.accounts.login(body, req.get("user-agent")))(res);
    return { redirect: "/continue" };
  }

  @Get("google")
  @ApiQuery({ name: "role", enum: ["VENDOR", "CUSTOMER"], required: false })
  start(@Res() res: Response, @Query("role") role?: string) {
    this.google.start(res, role);
  }

  @Get("google/callback")
  async finish(@Req() req: Request, @Res() res: Response) {
    try {
      await this.google.finish(req, res);
    } catch (error) {
      const reason =
        error instanceof ConflictException
          ? "existing"
          : error instanceof BadRequestException
            ? "signup"
            : "google";
      res.redirect(webOrigin + "/login?error=" + reason);
    }
  }

  @Post("forgot-password")
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      "Request a 30-minute password reset link. Response is independent of account existence.",
  })
  @ApiResponse({ status: 503, description: "Password recovery is disabled for this preview." })
  forgot(@Body() body: EmailDto) {
    if (!recoveryEnabled)
      throw new ServiceUnavailableException("Email recovery is unavailable in this preview.");
    void this.accounts
      .forgot(body.email)
      .catch(() =>
        Logger.error(
          "Reset delivery failed. Check database and mail configuration.",
        ),
      );
    return {
      message:
        "If this email has a password account, a reset link will arrive shortly.",
    };
  }

  @Post("reset-password")
  @HttpCode(204)
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async reset(@Body() body: ResetDto) {
    await this.accounts.reset(body);
  }

  @Post("refresh")
  @HttpCode(204)
  @ApiCookieAuth("refresh")
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.sessions.rotate(req, res);
  }

  @ApiOperation({
    summary: "Revoke the current session and clear both cookies",
  })
  @Post("logout")
  @HttpCode(204)
  @ApiCookieAuth("refresh")
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessions.logout(req, res);
  }

  @Get("me")
  @UseGuards(Sessions)
  @ApiCookieAuth()
  @ApiOkResponse({
    description:
      "Profile, permitted vendor relationships and the role-appropriate redirect path.",
  })
  me(@Req() req: AuthRequest) {
    return this.workspaces.me(req.actor.id);
  }

  @ApiOperation({ summary: "List the signed-in user’s active devices" })
  @Get("sessions")
  @UseGuards(Sessions)
  @ApiCookieAuth()
  sessionsList(@Req() req: AuthRequest) {
    return this.sessions.list(req.actor);
  }

  @ApiOperation({ summary: "Revoke an owned device session by UUID" })
  @Delete("sessions/:id")
  @UseGuards(Sessions)
  @ApiCookieAuth()
  @HttpCode(204)
  async revoke(
    @Req() req: AuthRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    await this.sessions.revoke(req.actor, id);
  }
}
