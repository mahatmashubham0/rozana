import 'reflect-metadata';
import { brand, production, webOrigin, port } from './config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { Request, Response, NextFunction } from 'express';
import cookieParser = require('cookie-parser');
import helmet from 'helmet';
import { AppModule } from './app.module';

export async function createApi() {
  const app = await NestFactory.create(AppModule, {
    abortOnError: false,
    rawBody: true,
  });
  app.setGlobalPrefix('api');
  app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }));
  app.use(cookieParser());
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      !(req.method === 'POST' && req.path === '/api/payments/callback')
    ) {
      const origin = req.get('origin');
      if (
        origin !== webOrigin &&
        (production || origin !== 'http://localhost:' + port)
      ) {
        res.status(403).json({ message: 'Request origin is not allowed.' });
        return;
      }
    }
    next();
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      validationError: { target: false, value: false },
    }),
  );
  if (!production) {
    const config = new DocumentBuilder()
      .setTitle(brand + ' API')
      .setVersion('1.2')
      .setDescription(
        'Browser requests use HttpOnly access and refresh cookies. Use the configured web origin for writes.',
      )
      .addCookieAuth('access', { type: 'apiKey' }, 'cookie')
      .addCookieAuth('refresh', { type: 'apiKey' }, 'refresh')
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, config),
    );
  }
  return app;
}
if (require.main === module) {
  void createApi()
    .then(async (app) => {
      app.enableShutdownHooks();
      await app.listen(port, production ? '0.0.0.0' : '127.0.0.1');
    })
    .catch(() => {
      console.error(
        'API failed to start. Check environment, database and port.',
      );
      process.exitCode = 1;
    });
}
