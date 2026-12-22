import { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import AdminConfigService from '@/services/admin/config/adminConfig.service';
import { AdminAuthMiddleware } from '../../middleware';
import TLogger, { Layer } from '@/logging/logger';
import { TError } from '@/errors';
import { updateConfigsSchema } from './schemas';

export default class AdminConfigController {
  private readonly logger = new TLogger(Layer.CONTROLLER);

  constructor(
    private readonly adminConfigService: AdminConfigService,
    private readonly adminAuthMiddleware: AdminAuthMiddleware
  ) {}

  async list(req: FastifyRequest, res: FastifyReply) {
    const logger = this.logger.setContext('controller.adminConfig.list', req.id);
    const admin = await this.adminAuthMiddleware.authenticate(req, res);
    if (!admin) return; // 401 already sent

    try {
      res.send(await this.adminConfigService.list(req.id));
      logger.info({ message: 'Listed configs', data: { adminId: admin.id, status: 200 } });
    } catch (error) {
      this.sendError(error, 'Failed to list configs', logger, res);
    }
  }

  async update(req: FastifyRequest, res: FastifyReply) {
    const logger = this.logger.setContext('controller.adminConfig.update', req.id);
    const admin = await this.adminAuthMiddleware.authenticate(req, res);
    if (!admin) return; // 401 already sent

    try {
      const request = updateConfigsSchema.parse(req.body);
      res.send(await this.adminConfigService.update(request, admin.id, req.id));
      logger.info({ message: 'Updated configs', data: { adminId: admin.id, status: 200 } });
    } catch (error) {
      this.sendError(error, 'Failed to update configs', logger, res);
    }
  }

  async revealSecret(req: FastifyRequest<{ Params: { key: string } }>, res: FastifyReply) {
    const logger = this.logger.setContext('controller.adminConfig.revealSecret', req.id);
    const admin = await this.adminAuthMiddleware.authenticate(req, res);
    if (!admin) return; // 401 already sent

    try {
      const secret = await this.adminConfigService.revealSecret(req.params.key, admin.id, req.id);
      res.header('Cache-Control', 'no-store').send(secret);
    } catch (error) {
      this.sendError(error, 'Failed to reveal secret config', logger, res);
    }
  }

  private sendError(error: unknown, message: string, logger: TLogger, res: FastifyReply) {
    if (error instanceof z.ZodError) {
      logger.warn({ message, data: { status: 400 } });
      return res.status(400).send({ message: 'Validation Error', errors: error.issues });
    }
    if (error instanceof TError) {
      logger[error.status >= 500 ? 'error' : 'warn']({ message, data: { status: error.status }, error });
      return res.status(error.status).send(error.toJSON());
    }
    logger.error({ message, error: error as Error });
    return res.status(500).send({ message: 'Internal Server Error' });
  }
}
