import { ApplicationConfig, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { enterDemoIfRequested } from './core/demo';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    // لو اللينك ديمو (/demo أو ?demo=1) بنخش وضع الديمو قبل أي حاجة — مفيش Firebase فيه
    provideAppInitializer(() => { enterDemoIfRequested(); }),
  ],
};
