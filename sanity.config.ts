"use client";

import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { schemaTypes } from "./src/sanity/schema";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;

const config = projectId && dataset
  ? defineConfig({
      name: "the-archiv-co",
      title: `THE ARCHIV CO. / Content (${dataset})`,
      projectId,
      dataset,
      basePath: "/admin",
      plugins: [structureTool()],
      schema: { types: schemaTypes },
    })
  : null;

export default config;
