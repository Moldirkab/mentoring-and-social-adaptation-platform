import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

afterEach(cleanup);

// The default of 1 second is too short on a busy or slow machine, such as the one that runs CI.
configure({ asyncUtilTimeout: 5000 });
