import { CategoryPage, categoryMetadata, type CategoryProps } from '@/components/sites/nextmax/CategoryPage';

export const generateMetadata = (props: CategoryProps) => categoryMetadata('movies', props);

function withDefaultLibrarySort(props: CategoryProps): CategoryProps {
  return {
    ...props,
    searchParams: props.searchParams.then((params) =>
      params.sort ? params : { ...params, sort: 'library' }
    ),
  };
}

export default function Page(props: CategoryProps) {
  return <CategoryPage category="movies" {...withDefaultLibrarySort(props)} />;
}
