import { Body, Controller, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt, IsString } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { configureApp } from './app.setup';

class SampleDto {
  @IsString()
  name: string;

  @IsInt()
  count: number;
}

// Exists only in this test, to check the global setup without a database.
@Controller('sample')
class SampleController {
  @Post()
  echo(@Body() dto: SampleDto) {
    return { isDto: dto instanceof SampleDto, dto };
  }
}

describe('configureApp', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SampleController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves every route under /api', async () => {
    await request(app.getHttpServer()).post('/sample').send({}).expect(404);
    await request(app.getHttpServer())
      .post('/api/sample')
      .send({ name: 'a', count: 1 })
      .expect(201);
  });

  it('strips unknown fields and turns the body into the DTO class', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/sample')
      .send({ name: 'a', count: 1, role: 'HR Admin' })
      .expect(201);

    expect(res.body).toEqual({ isDto: true, dto: { name: 'a', count: 1 } });
  });

  it('answers 400 with the failed rules for invalid data', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/sample')
      .send({ name: 5 })
      .expect(400);

    expect((res.body as { message: string[] }).message).toEqual(
      expect.arrayContaining([
        'name must be a string',
        'count must be an integer number',
      ]),
    );
  });
});
