import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { IsString, Matches, MaxLength } from 'class-validator';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtGuard } from '../auth/guards';
import { PrismaService } from '../common/prisma.service';

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'application/pdf', 'text/plain', 'application/zip']);
const ALLOWED = /^(image\/(png|jpe?g|gif|webp|avif)|application\/pdf|text\/plain|application\/zip)$/;
type UploadedFileData = { originalname: string; mimetype: string; size: number; buffer: Buffer };

class PresignDto {
  @IsString() @MaxLength(120) filename: string;
  @IsString() @Matches(ALLOWED, { message: 'unsupported content type' }) contentType: string;
}

@Controller('files')
export class FilesController {
  private bucket = process.env.S3_BUCKET ?? 'forum-uploads';
  private publicBase = process.env.S3_PUBLIC_ENDPOINT ?? 'http://localhost:9000';
  private uploadDir = resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
  private storageDriver = process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local';
  private makeS3Client(endpoint: string) {
    return new S3Client({
    region: process.env.S3_REGION ?? 'us-east-1',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY ?? 'minioadmin', secretAccessKey: process.env.S3_SECRET_KEY ?? 'minioadmin' },
    });
  }
  private s3 = this.makeS3Client(process.env.S3_ENDPOINT ?? this.publicBase);
  private publicS3 = this.makeS3Client(this.publicBase);

  @Post()
  @UseGuards(JwtGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  async upload(@Req() req, @UploadedFile() file: UploadedFileData) {
    if (!file) throw new BadRequestException('Attach a file');
    if (!ALLOWED_TYPES.has(file.mimetype)) throw new BadRequestException('Unsupported file type');
    const id = randomUUID();
    const extension = extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 12);
    const key = `uploads/${req.user.sub}/${id}${extension}`;
    const storageKey = this.storageDriver === 's3' ? `s3:${key}` : `${id}${extension}`;

    if (this.storageDriver === 's3') {
      await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: file.buffer, ContentType: file.mimetype }));
    } else {
      await mkdir(this.uploadDir, { recursive: true });
      await writeFile(join(this.uploadDir, storageKey), file.buffer, { flag: 'wx' });
    }

    const upload = await this.prisma.upload.create({
      data: { id, userId: req.user.sub, fileName: file.originalname.slice(0, 120), contentType: file.mimetype, size: file.size, storageKey },
    });
    return { id: upload.id, fileName: upload.fileName, contentType: upload.contentType, size: upload.size, fileUrl: `/api/files/${upload.id}/raw` };
  }

  /** Returns a short-lived PUT URL; the browser uploads directly to object storage. */
  @Post('presign')
  @UseGuards(JwtGuard)
  async presign(@Req() req, @Body() dto: PresignDto) {
    const safe = dto.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
    if (!safe) throw new BadRequestException('Bad filename');
    const key = `uploads/${req.user.sub}/${randomUUID()}-${safe}`;
    const uploadUrl = await getSignedUrl(this.publicS3, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: dto.contentType }), { expiresIn: 300 });
    return { uploadUrl, fileUrl: `${this.publicBase}/${this.bucket}/${key}`, key };
  }

  @Get(':id/raw')
  async raw(@Param('id') id: string, @Res() res) {
    const file = await this.prisma.upload.findUnique({ where: { id } });
    if (!file) throw new NotFoundException('File not found');
    if (file.storageKey.startsWith('s3:')) {
      const key = file.storageKey.slice(3);
      const url = await getSignedUrl(this.publicS3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: 3600 });
      return res.redirect(url);
    }
    return res.sendFile(resolve(this.uploadDir, file.storageKey));
  }

  /** Signed download URL for private buckets (the dev bucket is public-read, so fileUrl works directly). */
  @Post('sign-download')
  @UseGuards(JwtGuard)
  async signDownload(@Req() req, @Body() dto: { key: string }) {
    if (!dto?.key?.startsWith(`uploads/${req.user.sub}/`)) throw new BadRequestException('Bad key');
    return { url: await getSignedUrl(this.publicS3, new GetObjectCommand({ Bucket: this.bucket, Key: dto.key }), { expiresIn: 300 }) };
  }

  constructor(private prisma: PrismaService) {}
}
