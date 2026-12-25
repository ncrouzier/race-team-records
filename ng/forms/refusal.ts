import { Failure, reason } from '../site/api';

// Why a request failed, in words for the visitor
export const refusal = (failure: unknown, otherwise: string): string =>
    (failure as Partial<Failure>)?.status === -1 ? 'Network error. Please try again.' : reason(failure, otherwise);
