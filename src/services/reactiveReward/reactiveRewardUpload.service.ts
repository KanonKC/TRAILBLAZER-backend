import config from '@/config';
import { UploadedFileService } from '@/services/uploadedFile/uploadedFile.service';
import PresignedUploadService, { PresignedUploadPolicy } from '@/services/presignedUpload/presignedUpload.service';
import {
  AUDIO_MIME_TYPES,
  IMAGE_MIME_TYPES,
  VIDEO_MIME_TYPES,
} from './reactiveReward.logic';

const BYTES_PER_MB = 1024 * 1024;

function buildReactiveRewardPolicy(uploads: UploadedFileService): PresignedUploadPolicy {
  const { imageMaxMb, audioMaxMb, videoMaxMb, maxMediaSeconds } = config.reactiveReward;
  const maxDurationMs = maxMediaSeconds * 1000;
  return {
    redisKeyPrefix: 'reactiveReward:upload:',
    // A prefix of its own so a bucket lifecycle rule can expire abandoned uploads without touching real files
    pendingKey: (ownerId, token) => `pending-uploads/${ownerId}/${token}`,
    tokenTtlSeconds: (kind) => 60 * (kind === 'video' ? config.uploads.videoTokenTtlMinutes : config.uploads.tokenTtlMinutes),
    kinds: {
      image: { types: IMAGE_MIME_TYPES, maxBytes: imageMaxMb * BYTES_PER_MB },
      audio: {
        types: AUDIO_MIME_TYPES,
        maxBytes: audioMaxMb * BYTES_PER_MB,
        maxDurationMs,
        invalidMediaMessage: 'Invalid audio file',
        tooLongMessage: `Audio must be at most ${maxMediaSeconds} seconds`,
      },
      video: {
        types: VIDEO_MIME_TYPES,
        maxBytes: videoMaxMb * BYTES_PER_MB,
        maxDurationMs,
        invalidMediaMessage: 'Invalid video file',
        tooLongMessage: `Video must be at most ${maxMediaSeconds} seconds`,
      },
    },
    assertCanStore: (ownerId, sizeBytes, transactionId) => uploads.assertCanStore(ownerId, sizeBytes, transactionId),
    recheckStorageOnComplete: true,
    logName: 'reactiveRewardUpload',
  };
}

export default class ReactiveRewardUploadService {
  private readonly presignedUploads: PresignedUploadService;

  constructor(uploads: UploadedFileService) {
    this.presignedUploads = new PresignedUploadService(uploads, () => buildReactiveRewardPolicy(uploads));
  }

  begin(ownerId: string, input: unknown, transactionId?: string) {
    return this.presignedUploads.begin(ownerId, input, transactionId);
  }

  complete(ownerId: string, token: string, transactionId?: string) {
    return this.presignedUploads.complete(ownerId, token, transactionId);
  }
}
