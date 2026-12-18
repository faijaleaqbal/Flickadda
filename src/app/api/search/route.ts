import type { NextRequest } from 'next/server';
import { handleSearch } from '@/lib/searchApi';

export function GET(request: NextRequest) {
  return handleSearch(request);
}
