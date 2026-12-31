import { defineArrayMember, defineField, defineType } from "sanity";

const portfolioImage = defineType({
  name: "portfolioImage",
  title: "Image",
  type: "image",
  options: { hotspot: true },
  fields: [
    defineField({
      name: "alt",
      title: "Image description",
      description: "Describe the image for visitors using screen readers.",
      type: "string",
      validation: (rule) => rule.required(),
    }),
  ],
});

const orderField = defineField({
  name: "order",
  title: "Display order",
  description: "Smaller numbers appear first.",
  type: "number",
  initialValue: 0,
});

const printCollection = defineType({
  name: "printCollection",
  title: "Print collections",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Collection name", type: "string", validation: (rule) => rule.required() }),
    defineField({ name: "description", title: "Description", type: "text", rows: 3 }),
    defineField({ name: "image", title: "Cover image", type: "portfolioImage" }),
    orderField,
  ],
});

const artCategory = defineType({
  name: "artCategory",
  title: "Additional artwork categories",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Category name", type: "string", validation: (rule) => rule.required() }),
    defineField({ name: "description", title: "Description", type: "text", rows: 3 }),
    orderField,
  ],
});

const printArtwork = defineType({
  name: "printArtwork",
  title: "Artwork",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Artwork title", type: "string", validation: (rule) => rule.required() }),
    defineField({ name: "image", title: "Artwork image", type: "portfolioImage", validation: (rule) => rule.required() }),
    defineField({ name: "collection", title: "Collection", type: "reference", to: [{ type: "printCollection" }] }),
    defineField({ name: "description", title: "Description", type: "text", rows: 4 }),
    defineField({ name: "price", title: "Price or price guidance", type: "string", description: "For example, £45 or From £45." }),
    defineField({ name: "options", title: "Edition and framing options", type: "text", rows: 3 }),
    defineField({
      name: "category",
      title: "Artwork category",
      type: "string",
      options: { list: [{ title: "Original artwork", value: "original" }, { title: "Print", value: "print" }] },
      description: "Choose a category to include this work in the Originals or Prints page.",
    }),
    defineField({
      name: "additionalCategories",
      title: "Additional categories",
      description: "Add independent categories created in the content studio.",
      type: "array",
      of: [defineArrayMember({ type: "reference", to: [{ type: "artCategory" }] })],
      validation: (rule) => rule.unique(),
    }),
    defineField({ name: "dimensions", title: "Dimensions", type: "string" }),
    defineField({ name: "medium", title: "Medium and materials", type: "string" }),
    defineField({ name: "shipping", title: "Shipping information", type: "text", rows: 3 }),
    defineField({ name: "images", title: "Additional images", type: "array", of: [defineArrayMember({ type: "portfolioImage" })] }),
    defineField({ name: "featured", title: "Feature on the homepage", type: "boolean", initialValue: false }),
    defineField({
      name: "sold",
      title: "Sold",
      type: "boolean",
      initialValue: false,
      description: "Mark sold work in its category. Online inventory is not yet connected.",
    }),
    orderField,
  ],
});

const photograph = defineType({
  name: "photograph",
  title: "Photography",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Title", type: "string", validation: (rule) => rule.required() }),
    defineField({ name: "image", title: "Photograph", type: "portfolioImage", validation: (rule) => rule.required() }),
    defineField({ name: "caption", title: "Caption", type: "string" }),
    orderField,
  ],
});

const designProject = defineType({
  name: "designProject",
  title: "Design projects",
  type: "document",
  fields: [
    defineField({ name: "title", title: "Project name", type: "string", validation: (rule) => rule.required() }),
    defineField({
      name: "slug",
      title: "Page address",
      type: "slug",
      options: { source: "title", maxLength: 96 },
      validation: (rule) => rule.required().custom((slug) =>
        !slug?.current || (!/[\/?#%]/.test(slug.current) && ![".", ".."].includes(slug.current))
          ? true
          : "Use a single page address without /, ?, #, or %.",
      ),
    }),
    defineField({ name: "image", title: "Cover image", type: "portfolioImage", validation: (rule) => rule.required() }),
    defineField({ name: "client", title: "Client", type: "string" }),
    defineField({ name: "industry", title: "Industry", type: "string" }),
    defineField({ name: "summary", title: "Short introduction", type: "text", rows: 3 }),
    defineField({ name: "brief", title: "Project brief", type: "text", rows: 4 }),
    defineField({ name: "approach", title: "Creative direction and design decisions", type: "text", rows: 5 }),
    defineField({ name: "images", title: "Additional project images", type: "array", of: [defineArrayMember({ type: "portfolioImage" })] }),
    orderField,
  ],
});

export const schemaTypes = [portfolioImage, printCollection, artCategory, printArtwork, photograph, designProject];
