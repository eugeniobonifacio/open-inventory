import '@testing-library/jest-dom/vitest';
import { initI18n } from './i18n';

// jsdom reports en-US: tests run in English (assertions accept both languages where useful).
await initI18n();
