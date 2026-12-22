import RandomPoolUploadService from "./services/randomPool/randomPoolUpload.service";
import RandomPoolRepository from "./repositories/randomPool/randomPool.repository";
import RandomPoolService from "./services/randomPool/randomPool.service";
import RewardBindingRepository from "./repositories/rewardBinding/rewardBinding.repository";
import ReactiveRewardRepository from "./repositories/reactiveReward/reactiveReward.repository";
import ReactiveRewardService from "./services/reactiveReward/reactiveReward.service";
import ReactiveRewardUploadService from "./services/reactiveReward/reactiveRewardUpload.service";
import ReactiveRewardController from "./controllers/reactiveReward/reactiveReward.controller";
import ReactiveRewardEventController from "./controllers/reactiveReward/reactiveReward.event.controller";
import RandomPoolController from "./controllers/randomPool/randomPool.controller";
import fastify from 'fastify';
import { randomUUID } from 'node:crypto';
import config from './config';
import ClipShoutoutController from './controllers/clipShoutout/clipShoutout.controller';
import FirstWordController from './controllers/firstWord/firstWord.controller';
import RandomDbdPerkController from './controllers/randomDbdPerk/randomDbdPerk.controller';
import RandomDBDKillerController from './controllers/randomDBDKiller/randomDBDKiller.controller';
import RandomDBDKillerEventController from './controllers/randomDBDKiller/randomDBDKiller.event.controller';
import DBDKillerMasterController from './controllers/dbdKillerMaster/dbdKillerMaster.controller';
import WidgetTypeController from './controllers/widgetType/widgetType.controller';
import UserController from './controllers/user/user.controller';
import ExportVideoController from './controllers/exportVideo/exportVideo.controller';
import AdminController from './controllers/admin/admin.controller';
import WidgetController from './controllers/widget/widget.controller';
import DropImageController from './controllers/dropImage/dropImage.controller';
import NewYearCountdownController from './controllers/newYearCountdown/newYearCountdown.controller';
import NewYearCountdownEventController from './controllers/newYearCountdown/newYearCountdown.event.controller';
import NewYearCountdownRepository from './repositories/newYearCountdown/newYearCountdown.repository';
import NewYearCountdownService from './services/widget/newYearCountdown/newYearCountdown.service';
import TwitchChannelChatMessageEvent from './events/twitch/channelChatMessage/channelChatMessage.event';
import UploadedFileController from './controllers/uploadedFile/uploadedFile.controller';
import ExportVideoRepository from './repositories/exportVideo/exportVideo.repository';
import TwitchChannelChatNotificationEvent from './events/twitch/channelChatNotification/channelChatNotification.event';
import FirstWordRepository from './repositories/firstWord/firstWord.repository';
import RandomDbdPerkRepository from './repositories/randomDbdPerk/randomDbdPerk.repository';
import RandomDBDKillerRepository from './repositories/randomDBDKiller/randomDBDKiller.repository';
import DBDKillerMasterRepository from './repositories/dbdKillerMaster/dbdKillerMaster.repository';
import WidgetTypeRepository from './repositories/widgetType/widgetType.repository';
import UserRepository from './repositories/user/user.repository';
import WidgetRepository from './repositories/widget/widget.repository';
import DropImageRepository from './repositories/dropImage/dropImage.repository';
import { UploadedFileRepository } from './repositories/uploadedFile/uploadedFile.repository';
import ReferralRepository from './repositories/referral/referral.repository';
import ClipShoutoutService from './services/widget/clipShoutout/clipShoutout.service';
import FirstWordService from './services/widget/firstWord/firstWord.service';
import OverlayQueueService from './services/overlayQueue/overlayQueue.service';
import OverlayQueueController from './controllers/overlayQueue/overlayQueue.controller';
import RandomDbdPerkService from './services/widget/randomDbdPerk/randomDbdPerk.service';
import RandomDBDKillerService from './services/widget/randomDBDKiller/randomDBDKiller.service';
import UserService from './services/user/user.service';
import WidgetService from './services/widget/widget.service';
import RecapRepository from './repositories/recap/recap.repository';
import RecapService from './services/recap/recap.service';
import RecapController from './controllers/recap/recap.controller';
import DropImageService from './services/widget/dropImage/dropImage.service';
import ExportVideoService from './services/widget/exportVideo/exportVideo.service';
import { UploadedFileService } from './services/uploadedFile/uploadedFile.service';
import ReferralService from './services/referral/referral.service';
import SpotifySongRequestRepository from './repositories/spotifySongRequest/spotifySongRequest.repository';
import SpotifySongRequestService from './services/widget/spotifySongRequest/spotifySongRequest.service';
import SpotifySongRequestController from './controllers/spotifySongRequest/spotifySongRequest.controller';
import SpotifyProvider from './providers/spotify/index';
import EndCreditRepository from './repositories/endCredit/endCredit.repository';
import EndCreditService from './services/widget/endCredit/endCredit.service';
import EndCreditController from './controllers/endCredit/endCredit.controller';

import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { FastifySSEPlugin } from 'fastify-sse-v2';
import ClipShoutoutEventController from './controllers/clipShoutout/clipShoutout.event.controller';
import DropImageEventController from './controllers/dropImage/dropImage.event.controller';
import ChristmasTreeController from './controllers/christmasTree/christmasTree.controller';
import ChristmasTreePublicController from './controllers/christmasTree/christmasTree.public.controller';
import ChristmasTreeEventController from './controllers/christmasTree/christmasTree.event.controller';
import ChristmasTreeRepository from './repositories/christmasTree/christmasTree.repository';
import ChristmasTreeService from './services/widget/christmasTree/christmasTree.service';
import EndCreditEventController from './controllers/endCredit/endCredit.event.controller';
import FirstWordEventController from './controllers/firstWord/firstWord.event.controller';
import SystemController from './controllers/system/system.controller';
import TwitchController from './controllers/twitch/twitch.controller';
import TwitchGqlController from './controllers/twitch/twitch-gql.controller';
import TwitchChannelRedemptionAddEvent from './events/twitch/channelRedemptionAdd/channelRedemptionAdd.event';
import { registerChannelRedemptionAddV2Route } from './events/twitch/channelRedemptionAdd/channelRedemptionAdd.route';
import RedemptionClaimService from './services/redemptionClaim/redemptionClaim.service';
import TwitchStreamOnlineEvent from './events/twitch/streamOnline/streamOnline.event';
import TwitchStreamOfflineEvent from './events/twitch/streamOffline/streamOffline.event';
import TwitchChannelFollowEvent from './events/twitch/channelFollow/channelFollow.event';
import TwitchChannelSubscribeEvent from './events/twitch/channelSubscribe/channelSubscribe.event';
import TwitchChannelRaidEvent from './events/twitch/channelRaid/channelRaid.event';
import TwitchChannelBitsUseEvent from './events/twitch/channelBitsUse/channelBitsUse.event';
import TwitchGql from './providers/twitchGql';
import AuthRepository from './repositories/auth/auth.repository';
import ClipShoutoutRepository from './repositories/clipShoutout/clipShoutout.repository';
import AuthService from './services/auth/auth.service';
import SystemService from './services/system/system.service';
import TwitchService from './services/twitch/twitch';
import Sightengine from './providers/sightengine';
import AuthController from './controllers/auth/auth.controller';
import LinkedAccountController from './controllers/linkedAccount/linkedAccount.controller';
import LinkedAccountRepository from './repositories/linkedAccount/linkedAccount.repository';
import LinkedAccountService from './services/linkedAccount/linkedAccount.service';
import { AuthMiddleware, AdminAuthMiddleware } from './controllers/middleware';
import { Google } from 'arctic';
import TbCron from './cron';
import EventSubReconcilerRepository from "./repositories/eventSubReconciler/eventSubReconciler.repository";
import EventSubReconcilerService from "./services/twitch/eventSubReconciler/eventSubReconciler.service";
import AdminAuthRepository from './repositories/adminAuth/adminAuth.repository';
import AdminAuthService from './services/admin/auth/adminAuth.service';
import AdminAuthController from './controllers/admin/auth/adminAuth.controller';
import AdminUserService from './services/admin/user/adminUser.service';
import AdminUserController from './controllers/admin/user/adminUser.controller';
import ConfigOverrideRepository from './repositories/configOverride/configOverride.repository';
import ConfigOverrideService from './services/config/configOverride.service';
import AdminConfigService from './services/admin/config/adminConfig.service';
import AdminConfigController from './controllers/admin/config/adminConfig.controller';
import WidgetTypeService from './services/widgetType/widgetType.service';

// Providers
const twitchGql = new TwitchGql(config);
const sightengine = new Sightengine(config);
const googleAdminOAuth = new Google(
  config.googleAdmin.clientId,
  config.googleAdmin.clientSecret,
  config.googleAdmin.redirectUrl
);

// Repository Layer
const userRepository = new UserRepository();
const firstWordRepository = new FirstWordRepository();
const authRepository = new AuthRepository();

const clipShoutoutRepository = new ClipShoutoutRepository();
const dropImageRepository = new DropImageRepository();
const christmasTreeRepository = new ChristmasTreeRepository();
const endCreditRepository = new EndCreditRepository();

const randomDbdPerkRepository = new RandomDbdPerkRepository();
const randomDBDKillerRepository = new RandomDBDKillerRepository();
const dbdKillerMasterRepository = new DBDKillerMasterRepository();
const widgetTypeRepository = new WidgetTypeRepository();
const widgetRepository = new WidgetRepository();
const eventSubReconcilerRepository = new EventSubReconcilerRepository();
const uploadedFileRepository = new UploadedFileRepository();
const linkedAccountRepository = new LinkedAccountRepository();
const exportVideoRepository = new ExportVideoRepository();
const referralRepository = new ReferralRepository();
const adminAuthRepository = new AdminAuthRepository();

// Service Layer
const systemService = new SystemService();
// Paces overlay events so a burst of viewers cannot cut each other off.
const overlayQueueService = new OverlayQueueService();
const authService = new AuthService(config, authRepository, userRepository);
const userService = new UserService(config, userRepository, authRepository, authService);
const referralService = new ReferralService(referralRepository, userService);
userService.setReferralService(referralService);
const widgetService = new WidgetService(widgetRepository, userService, userRepository);
userService.setWidgetService(widgetService);
overlayQueueService.setWidgetService(widgetService);
overlayQueueService.setAuthService(authService);
const firstWordService = new FirstWordService(
  config,
  firstWordRepository,
  userRepository,
  widgetService,
  overlayQueueService
);

const clipShoutoutService = new ClipShoutoutService(
  config,
  clipShoutoutRepository,
  userRepository,
  authService,
  twitchGql,
  widgetService,
  overlayQueueService
);
const dropImageService = new DropImageService(
  dropImageRepository,
  userRepository,
  sightengine,
  widgetService,
  overlayQueueService
);
const christmasTreeService = new ChristmasTreeService(
  christmasTreeRepository,
  userRepository,
  widgetService,
  sightengine
);
const endCreditService = new EndCreditService(
  endCreditRepository,
  userRepository,
  widgetService,
  authService,
  overlayQueueService
);

const randomDbdPerkService = new RandomDbdPerkService(
  randomDbdPerkRepository,
  userRepository,
  widgetService
);
const randomDBDKillerService = new RandomDBDKillerService(
  randomDBDKillerRepository,
  dbdKillerMasterRepository,
  userRepository,
  widgetService,
  overlayQueueService
);
const uploadedFileService = new UploadedFileService(config, uploadedFileRepository, userService);
const twitchService = new TwitchService(authService);
const linkedAccountService = new LinkedAccountService(config, linkedAccountRepository);
const exportVideoService = new ExportVideoService(
  exportVideoRepository,
  userService,
  authService,
  widgetService,
  twitchGql
);
const spotifyProvider = new SpotifyProvider(config, linkedAccountRepository);
const spotifySongRequestRepository = new SpotifySongRequestRepository();
const spotifySongRequestService = new SpotifySongRequestService(
  spotifySongRequestRepository,
  userRepository,
  spotifyProvider,
  widgetService,
  authService
);
const adminAuthService = new AdminAuthService(config, adminAuthRepository, googleAdminOAuth);
const adminUserService = new AdminUserService(userRepository, widgetService, twitchService);
const widgetTypeService = new WidgetTypeService(config, widgetTypeRepository);

// Middleware Layer
const authMiddleware = new AuthMiddleware(userService);
const adminAuthMiddleware = new AdminAuthMiddleware(adminAuthService);

// Controller Layer
const systemController = new SystemController(systemService);
const authController = new AuthController(authService, authMiddleware);
const userController = new UserController(config, userService, referralService, authMiddleware);
const adminController = new AdminController(userService, adminAuthMiddleware);
const adminAuthController = new AdminAuthController(config, adminAuthService, adminAuthMiddleware);
const adminUserController = new AdminUserController(adminUserService, adminAuthMiddleware);
const firstWordEventController = new FirstWordEventController(firstWordService);
const firstWordController = new FirstWordController(firstWordService, firstWordEventController);
const clipShoutoutEventController = new ClipShoutoutEventController(clipShoutoutService);

const clipShoutoutController = new ClipShoutoutController(
  clipShoutoutService,
  clipShoutoutEventController
);
const dropImageController = new DropImageController(dropImageService);
const christmasTreeController = new ChristmasTreeController(christmasTreeService);
const christmasTreePublicController = new ChristmasTreePublicController(christmasTreeService);
const christmasTreeEventController = new ChristmasTreeEventController(christmasTreeService, widgetService);
const endCreditController = new EndCreditController(endCreditService);
const dropImageEventController = new DropImageEventController(widgetService);
const endCreditEventController = new EndCreditEventController(widgetService);
const randomDbdPerkController = new RandomDbdPerkController(randomDbdPerkService);
const rewardBindingRepository = new RewardBindingRepository();
const randomPoolService = new RandomPoolService(new RandomPoolRepository(), widgetService, overlayQueueService, twitchService, () => config.twitch.defaultBotId, rewardBindingRepository);
const randomPoolController = new RandomPoolController(randomPoolService, new RandomPoolUploadService(uploadedFileService));
const reactiveRewardService = new ReactiveRewardService(
  new ReactiveRewardRepository(),
  rewardBindingRepository,
  widgetService,
  overlayQueueService,
  twitchService
);
const reactiveRewardEventController = new ReactiveRewardEventController(widgetService);
const reactiveRewardController = new ReactiveRewardController(
  reactiveRewardService,
  new ReactiveRewardUploadService(uploadedFileService),
  reactiveRewardEventController
);
const randomDBDKillerController = new RandomDBDKillerController(randomDBDKillerService);
const randomDBDKillerEventController = new RandomDBDKillerEventController(widgetService);
const dbdKillerMasterController = new DBDKillerMasterController(dbdKillerMasterRepository);
const newYearCountdownService = new NewYearCountdownService(new NewYearCountdownRepository(), widgetService);
const newYearCountdownController = new NewYearCountdownController(newYearCountdownService);
const newYearCountdownEventController = new NewYearCountdownEventController(
  newYearCountdownService,
  widgetService
);
const recapController = new RecapController(new RecapService(new RecapRepository()));

const widgetTypeController = new WidgetTypeController(
  widgetTypeRepository,
  widgetTypeService,
  adminAuthMiddleware
);
const widgetController = new WidgetController(widgetService);
const overlayQueueController = new OverlayQueueController(overlayQueueService, widgetService);
const uploadedFileController = new UploadedFileController(uploadedFileService);
const twitchController = new TwitchController(twitchService);
const linkedAccountController = new LinkedAccountController(linkedAccountService, authMiddleware);
const twitchGqlController = new TwitchGqlController(twitchGql);
const exportVideoController = new ExportVideoController(exportVideoService);
const spotifySongRequestController = new SpotifySongRequestController(spotifySongRequestService);

// Event Layer
const twitchChannelChatMessageEvent = new TwitchChannelChatMessageEvent(
  firstWordService,
  dropImageService,
  spotifySongRequestService
);
const twitchStreamOnlineEvent = new TwitchStreamOnlineEvent(firstWordService, endCreditService);
const twitchStreamOfflineEvent = new TwitchStreamOfflineEvent(exportVideoService);
const twitchChannelChatNotificationEvent = new TwitchChannelChatNotificationEvent(
  clipShoutoutService
);
const redemptionClaimService = new RedemptionClaimService();
const twitchChannelRedemptionAddEvent = new TwitchChannelRedemptionAddEvent(
  randomDbdPerkService,
  dropImageService,
  randomDBDKillerService,
  randomPoolService,
  redemptionClaimService,
  config.twitch.eventSubSecret,
  reactiveRewardService
);
const twitchChannelFollowEvent = new TwitchChannelFollowEvent(endCreditService);
const twitchChannelSubscribeEvent = new TwitchChannelSubscribeEvent(endCreditService);
const twitchChannelRaidEvent = new TwitchChannelRaidEvent(endCreditService);
const twitchChannelBitsUseEvent = new TwitchChannelBitsUseEvent(endCreditService);

// Cron
const eventSubReconcilerService = new EventSubReconcilerService(eventSubReconcilerRepository, firstWordService, endCreditService);
const tbCron = new TbCron(userService, linkedAccountService, eventSubReconcilerService);

// Settings that admins can change; index.ts starts this before the server listens
const configOverrideRepository = new ConfigOverrideRepository();
const configOverrideService = new ConfigOverrideService(configOverrideRepository, tbCron);
const adminConfigController = new AdminConfigController(
  new AdminConfigService(configOverrideRepository, configOverrideService),
  adminAuthMiddleware
);

// genReqId is a UUID (not fastify's default incrementing counter) so it can
// be safely used as the transaction_id threaded through every log line for
// a single request.
const server = fastify({ genReqId: () => randomUUID() });

server.register(cors, {
  origin: true, // Allow all origins (overlay SSE endpoints use key-based auth)
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
});

server.register(multipart);

server.register(cookie, {
  secret: config.cookieSecret,
  parseOptions: {},
});

server.get('/health', systemController.health.bind(systemController));

server.put('/api/v1/admin/users/:id', adminController.updateUser.bind(adminController));
server.post(
  '/api/v1/admin/bulk-adjust-tier',
  adminController.bulkAdjustTierAndWidgets.bind(adminController)
);

server.get('/api/v1/admin/auth/google', adminAuthController.google.bind(adminAuthController));
server.get(
  '/api/v1/admin/auth/google/callback',
  adminAuthController.googleCallback.bind(adminAuthController)
);
server.post('/api/v1/admin/auth/refresh', adminAuthController.refresh.bind(adminAuthController));
server.post('/api/v1/admin/auth/logout', adminAuthController.logout.bind(adminAuthController));
server.get('/api/v1/admin/auth/me', adminAuthController.me.bind(adminAuthController));

server.get('/api/v1/admin/users', adminUserController.list.bind(adminUserController));
server.get('/api/v1/admin/users/:id', adminUserController.get.bind(adminUserController));
server.get(
  '/api/v1/admin/users/:id/widgets',
  adminUserController.getWidgets.bind(adminUserController)
);
server.get(
  '/api/v1/admin/users/:id/event-subs',
  adminUserController.getEventSubs.bind(adminUserController)
);
server.post(
  '/api/v1/admin/users/:id/event-subs/:type',
  adminUserController.subscribeEvent.bind(adminUserController)
);
server.delete(
  '/api/v1/admin/users/:id/event-subs/:type',
  adminUserController.unsubscribeEvent.bind(adminUserController)
);
server.get(
  '/api/v1/admin/twitch/events',
  adminUserController.listEventDefinitions.bind(adminUserController)
);

server.get('/api/v1/admin/configs', adminConfigController.list.bind(adminConfigController));
server.put('/api/v1/admin/configs', adminConfigController.update.bind(adminConfigController));
server.post(
  '/api/v1/admin/configs/:key/reveal',
  adminConfigController.revealSecret.bind(adminConfigController)
);

server.post('/api/v1/admin/widget-types', widgetTypeController.create.bind(widgetTypeController));
server.put(
  '/api/v1/admin/widget-types/:id',
  widgetTypeController.update.bind(widgetTypeController)
);
server.delete(
  '/api/v1/admin/widget-types/:id',
  widgetTypeController.delete.bind(widgetTypeController)
);
server.post(
  '/api/v1/admin/widget-types/upload-icon',
  widgetTypeController.uploadIcon.bind(widgetTypeController)
);

server.get('/api/v1/login', userController.login.bind(userController));
server.get('/api/v1/user/me', userController.me.bind(userController));
server.get('/api/v1/user/tier', userController.getTier.bind(userController));
server.get('/api/v1/user/referral-status', userController.getReferralStatus.bind(userController));
server.get('/api/v1/users/showcase', userController.listShowcase.bind(userController));
server.post('/api/v1/logout', authController.logout.bind(authController));
server.post(
  '/api/v1/auth/twitch-gql-token',
  authController.syncTwitchGqlToken.bind(authController)
);
server.post('/api/v1/refresh-token', userController.refresh.bind(userController));

// Overlays report here when the item they were showing actually finished.
server.post(
  '/api/v1/overlay-queue/:userId/:slug/ack',
  overlayQueueController.ack.bind(overlayQueueController)
);

server.post('/api/v1/first-word', firstWordController.create.bind(firstWordController));
server.get('/api/v1/first-word', firstWordController.get.bind(firstWordController));
server.put('/api/v1/first-word', firstWordController.update.bind(firstWordController));
server.post(
  '/api/v1/first-word/refresh-key',
  firstWordController.refreshKey.bind(firstWordController)
);
server.delete('/api/v1/first-word', firstWordController.delete.bind(firstWordController));
server.post(
  '/api/v1/first-word/chatters/reset',
  firstWordController.resetChatters.bind(firstWordController)
);
server.get(
  '/api/v1/first-word/chatters',
  firstWordController.listChatters.bind(firstWordController)
);

server.post(
  '/api/v1/first-word/custom-replies',
  firstWordController.createCustomReply.bind(firstWordController)
);
server.get(
  '/api/v1/first-word/custom-replies',
  firstWordController.listCustomReplies.bind(firstWordController)
);
server.put(
  '/api/v1/first-word/custom-replies/:id',
  firstWordController.updateCustomReply.bind(firstWordController)
);
server.delete(
  '/api/v1/first-word/custom-replies/:id',
  firstWordController.deleteCustomReply.bind(firstWordController)
);

server.post('/api/v1/clip-shoutout', clipShoutoutController.create.bind(clipShoutoutController));
server.get('/api/v1/clip-shoutout', clipShoutoutController.get.bind(clipShoutoutController));
server.put('/api/v1/clip-shoutout', clipShoutoutController.update.bind(clipShoutoutController));
server.post(
  '/api/v1/clip-shoutout/refresh-key',
  clipShoutoutController.refreshKey.bind(clipShoutoutController)
);

server.delete('/api/v1/clip-shoutout', clipShoutoutController.delete.bind(clipShoutoutController));

server.post(
  '/api/v1/random-dbd-perk',
  randomDbdPerkController.create.bind(randomDbdPerkController)
);
server.get('/api/v1/random-dbd-perk', randomDbdPerkController.get.bind(randomDbdPerkController));
server.put('/api/v1/random-dbd-perk', randomDbdPerkController.update.bind(randomDbdPerkController));
server.post(
  '/api/v1/random-dbd-perk/refresh-key',
  randomDbdPerkController.refreshKey.bind(randomDbdPerkController)
);
server.delete(
  '/api/v1/random-dbd-perk',
  randomDbdPerkController.delete.bind(randomDbdPerkController)
);

server.post(
  '/api/v1/random-dbd-killer',
  randomDBDKillerController.create.bind(randomDBDKillerController)
);
server.get(
  '/api/v1/random-dbd-killer',
  randomDBDKillerController.get.bind(randomDBDKillerController)
);
server.put(
  '/api/v1/random-dbd-killer',
  randomDBDKillerController.update.bind(randomDBDKillerController)
);
server.post(
  '/api/v1/random-dbd-killer/refresh-key',
  randomDBDKillerController.refreshKey.bind(randomDBDKillerController)
);
server.delete(
  '/api/v1/random-dbd-killer',
  randomDBDKillerController.delete.bind(randomDBDKillerController)
);

server.get(
  '/api/v1/dbd-killer-master',
  dbdKillerMasterController.list.bind(dbdKillerMasterController)
);
server.get('/api/v1/widget-types', widgetTypeController.list.bind(widgetTypeController));

server.post('/api/v1/drop-image', dropImageController.create.bind(dropImageController));
server.get('/api/v1/drop-image', dropImageController.get.bind(dropImageController));
server.put('/api/v1/drop-image', dropImageController.update.bind(dropImageController));
server.post(
  '/api/v1/drop-image/refresh-key',
  dropImageController.refreshKey.bind(dropImageController)
);
server.delete('/api/v1/drop-image', dropImageController.delete.bind(dropImageController));

server.get('/api/v1/christmas-tree', christmasTreeController.get.bind(christmasTreeController));
server.post('/api/v1/christmas-tree', christmasTreeController.create.bind(christmasTreeController));
server.put('/api/v1/christmas-tree', christmasTreeController.update.bind(christmasTreeController));
server.delete('/api/v1/christmas-tree', christmasTreeController.delete.bind(christmasTreeController));
server.post(
  '/api/v1/christmas-tree/refresh-key',
  christmasTreeController.refreshOverlayKey.bind(christmasTreeController)
);
server.post(
  '/api/v1/christmas-tree/refresh-public-key',
  christmasTreeController.refreshPublicKey.bind(christmasTreeController)
);
server.delete(
  '/api/v1/christmas-tree/ornaments/:id',
  christmasTreeController.removeOrnament.bind(christmasTreeController)
);
// Public (no login): the visitor decorates the tree, identified by an X-Device-Id header.
server.get(
  '/api/v1/public/christmas-tree/:publicKey',
  christmasTreePublicController.get.bind(christmasTreePublicController)
);
server.put(
  '/api/v1/public/christmas-tree/:publicKey/ornament',
  christmasTreePublicController.save.bind(christmasTreePublicController)
);
server.get(
  '/api/v1/public/christmas-tree/ornaments/:id/image',
  christmasTreePublicController.image.bind(christmasTreePublicController)
);

server.post('/api/v1/end-credit', endCreditController.create.bind(endCreditController));
server.get('/api/v1/end-credit', endCreditController.get.bind(endCreditController));
server.put('/api/v1/end-credit', endCreditController.update.bind(endCreditController));
server.post(
  '/api/v1/end-credit/refresh-key',
  endCreditController.refreshKey.bind(endCreditController)
);
server.delete('/api/v1/end-credit', endCreditController.delete.bind(endCreditController));
server.post('/api/v1/end-credit/test', endCreditController.test.bind(endCreditController));

server.post(
  '/api/v1/spotify-song-request',
  spotifySongRequestController.create.bind(spotifySongRequestController)
);
server.get(
  '/api/v1/spotify-song-request',
  spotifySongRequestController.get.bind(spotifySongRequestController)
);
server.put(
  '/api/v1/spotify-song-request',
  spotifySongRequestController.update.bind(spotifySongRequestController)
);
server.delete(
  '/api/v1/spotify-song-request',
  spotifySongRequestController.delete.bind(spotifySongRequestController)
);
server.post(
  '/api/v1/spotify-song-request/test',
  spotifySongRequestController.test.bind(spotifySongRequestController)
);

server.post('/api/v1/export-video', exportVideoController.create.bind(exportVideoController));
server.get('/api/v1/export-video', exportVideoController.get.bind(exportVideoController));
server.put('/api/v1/export-video', exportVideoController.update.bind(exportVideoController));
server.delete('/api/v1/export-video', exportVideoController.delete.bind(exportVideoController));
server.post(
  '/api/v1/export-video/history',
  exportVideoController.createHistory.bind(exportVideoController)
);
server.get(
  '/api/v1/export-video/history',
  exportVideoController.listHistory.bind(exportVideoController)
);
server.get(
  '/api/v1/export-video/history/:historyId',
  exportVideoController.getHistory.bind(exportVideoController)
);
server.delete(
  '/api/v1/export-video/history/:historyId',
  exportVideoController.deleteHistory.bind(exportVideoController)
);
server.post('/api/v1/export-video/test', exportVideoController.test.bind(exportVideoController));

server.post(
  '/api/v1/new-year-countdown',
  newYearCountdownController.create.bind(newYearCountdownController)
);
server.get(
  '/api/v1/new-year-countdown',
  newYearCountdownController.get.bind(newYearCountdownController)
);
server.put(
  '/api/v1/new-year-countdown',
  newYearCountdownController.update.bind(newYearCountdownController)
);
server.post(
  '/api/v1/new-year-countdown/refresh-key',
  newYearCountdownController.refreshKey.bind(newYearCountdownController)
);
server.delete(
  '/api/v1/new-year-countdown',
  newYearCountdownController.delete.bind(newYearCountdownController)
);

server.get('/api/v1/recap/:year', recapController.get.bind(recapController));

server.get('/api/v1/widgets', widgetController.list.bind(widgetController));
server.get(
  '/api/v1/widgets/first-enabled',
  widgetController.getFirstEnabled.bind(widgetController)
);
server.get('/api/v1/widgets/quota', widgetController.getQuota.bind(widgetController));
server.get(
  '/api/v1/widgets/validate-overlay/:key',
  widgetController.validateOverlayAccess.bind(widgetController)
);
server.put('/api/v1/widgets/:id', widgetController.update.bind(widgetController));
server.patch('/api/v1/widgets/:id/enable', widgetController.updateEnable.bind(widgetController));
server.delete('/api/v1/widgets/:id', widgetController.delete.bind(widgetController));

server.get(
  '/api/v1/uploaded-files/total-size',
  uploadedFileController.getTotalFileSize.bind(uploadedFileController)
);
server.post('/api/v1/uploaded-files', uploadedFileController.create.bind(uploadedFileController));
server.get('/api/v1/uploaded-files', uploadedFileController.list.bind(uploadedFileController));
server.get('/api/v1/uploaded-files/:id', uploadedFileController.get.bind(uploadedFileController));
server.put(
  '/api/v1/uploaded-files/:id',
  uploadedFileController.update.bind(uploadedFileController)
);
server.delete(
  '/api/v1/uploaded-files/:id',
  uploadedFileController.delete.bind(uploadedFileController)
);

server.get(
  '/api/v1/twitch/channel-rewards',
  twitchController.listChannelRewards.bind(twitchController)
);
server.get('/api/v1/twitch/user', twitchController.getUser.bind(twitchController));
server.get('/api/v1/twitch/event-subs', twitchController.listEventSubs.bind(twitchController));
server.post(
  '/api/v1/twitch/export-videos',
  twitchGqlController.exportVideoToYoutube.bind(twitchGqlController)
);

server.get('/api/v1/linked-accounts', linkedAccountController.list.bind(linkedAccountController));
server.post(
  '/api/v1/linked-accounts/:platform/bind',
  linkedAccountController.bind.bind(linkedAccountController)
);
server.delete(
  '/api/v1/linked-accounts/:platform',
  linkedAccountController.unbind.bind(linkedAccountController)
);

server.register(FastifySSEPlugin);
server.get(
  '/api/v1/events/first-word/:userId',
  firstWordEventController.sse.bind(firstWordEventController)
);
server.get(
  '/api/v1/events/clip-shoutout/:userId',
  clipShoutoutEventController.sse.bind(clipShoutoutEventController)
);
server.get(
  '/api/v1/events/drop-image/:userId',
  dropImageEventController.sse.bind(dropImageEventController)
);
server.get(
  '/api/v1/events/christmas-tree/:userId',
  christmasTreeEventController.sse.bind(christmasTreeEventController)
);
server.get(
  '/api/v1/overlay/christmas-tree/:userId',
  christmasTreeEventController.state.bind(christmasTreeEventController)
);
server.get(
  '/api/v1/events/random-dbd-killer/:userId',
  randomDBDKillerEventController.sse.bind(randomDBDKillerEventController)
);
server.get(
  '/api/v1/events/end-credit/:userId',
  endCreditEventController.sse.bind(endCreditEventController)
);
server.get(
  '/api/v1/events/reactive-reward/:userId',
  reactiveRewardEventController.sse.bind(reactiveRewardEventController)
);
server.get(
  '/api/v1/events/new-year-countdown/:userId',
  newYearCountdownEventController.sse.bind(newYearCountdownEventController)
);
server.get(
  '/api/v1/end-credit/:userId/records',
  endCreditController.getRecords.bind(endCreditController)
);

server.post(
  '/webhook/v1/twitch/event-sub/channel-chat-message',
  twitchChannelChatMessageEvent.handle.bind(twitchChannelChatMessageEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/stream-online',
  twitchStreamOnlineEvent.handle.bind(twitchStreamOnlineEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/stream-offline',
  twitchStreamOfflineEvent.handle.bind(twitchStreamOfflineEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/channel-chat-notification',
  twitchChannelChatNotificationEvent.handle.bind(twitchChannelChatNotificationEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/channel-redemption-add',
  twitchChannelRedemptionAddEvent.handle.bind(twitchChannelRedemptionAddEvent)
);
// Signed successor of the v1 route above; the v1 route is removed once no subscription uses it any more.
registerChannelRedemptionAddV2Route(
  server,
  twitchChannelRedemptionAddEvent.handleSigned.bind(twitchChannelRedemptionAddEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/channel-follow',
  twitchChannelFollowEvent.handle.bind(twitchChannelFollowEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/channel-subscribe',
  twitchChannelSubscribeEvent.handle.bind(twitchChannelSubscribeEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/channel-raid',
  twitchChannelRaidEvent.handle.bind(twitchChannelRaidEvent)
);
server.post(
  '/webhook/v1/twitch/event-sub/channel-bits-use',
  twitchChannelBitsUseEvent.handle.bind(twitchChannelBitsUseEvent)
);

randomPoolController.register(server);
reactiveRewardController.register(server);
overlayQueueService.start();

export { overlayQueueService, configOverrideService };
export default server;
