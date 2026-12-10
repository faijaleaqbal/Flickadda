import { CategoryPage, categoryMetadata, type CategoryProps } from '@/components/sites/nextmax/CategoryPage';

export const generateMetadata = (props: CategoryProps) => categoryMetadata('kids', props);

export default function Page(props: CategoryProps) {
  return <CategoryPage category="kids" {...props} />;
}
