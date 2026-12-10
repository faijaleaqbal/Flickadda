import { CategoryPage, categoryMetadata, type CategoryProps } from '@/components/sites/nextmax/CategoryPage';

export const generateMetadata = (props: CategoryProps) => categoryMetadata('shows', props);

export default function Page(props: CategoryProps) {
  return <CategoryPage category="shows" {...props} />;
}
