import { routes } from '../app.routes';

describe('legal routes', () => {
  it.each(['impressum', 'datenschutz'])('serves the public /%s route', async (path) => {
    const route = routes.find((candidate) => candidate.path === path);

    expect(route).toBeTruthy();
    expect(route?.canActivate).toBeUndefined();
    expect(route?.loadComponent).toBeTypeOf('function');
    expect(await route?.loadComponent?.()).toBeTruthy();
  });
});
