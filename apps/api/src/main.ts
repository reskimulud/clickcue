import 'dotenv/config';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';

// dotenv/config loads local env for the API workspace; Docker/Vercel inject env directly.
const logger = new Logger('Bootstrap');
if (!process.env.GOOGLE_TTS_API_KEY) {
  logger.warn('GOOGLE_TTS_API_KEY is not set: POST /tts will return 503.');
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true }),
  );

  const origins = (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.includes('*') ? true : origins,
    methods: ['GET', 'POST'],
  });

  const host = process.env.NODE_ENV === 'development' ? '127.0.0.1' : '0.0.0.0';
  await app.listen(Number(process.env.PORT ?? 3001), host);
}

void bootstrap();
