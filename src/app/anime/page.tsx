import { CategoryPage, categoryMetadata, type CategoryProps } from '@/components/sites/nextmax/CategoryPage';

export const generateMetadata = (props: CategoryProps) => categoryMetadata('anime', props);

export default function Page(props: CategoryProps) {
  return <CategoryPage category="anime" {...props} />;
}
