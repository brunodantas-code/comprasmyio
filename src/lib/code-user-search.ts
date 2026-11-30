import { filterOptions, type SearchableOption } from '@/components/ui/searchable-select';

export function filterCodeUsers(options: SearchableOption[], query: string) {
  return filterOptions(options, query);
}