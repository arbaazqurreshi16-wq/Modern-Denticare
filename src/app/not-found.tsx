import { ButtonLink, PageHeader, Section } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" intro="The page you were looking for is not here." />
      <Section><ButtonLink href="/">Go to the home page</ButtonLink></Section>
    </>
  );
}
