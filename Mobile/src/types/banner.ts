export interface PromoBanner {
  _id: string;
  title: string;
  imageData: string;
  linkUrl?: string;
  active: boolean;
  sortOrder: number;
}
