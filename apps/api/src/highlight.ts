import { HIGHLIGHTS } from '@dayferry/domain';
import { z } from 'zod';

export const highlight = z.enum(HIGHLIGHTS).nullable().optional();
