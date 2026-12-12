import { Table, VisuallyHidden } from '@chakra-ui/react';
import type { ReactNode } from 'react';

export interface ChartTableRow {
  id: string | number;
  /** The first cell names the row. The rest line up as numbers. */
  cells: [ReactNode, ...ReactNode[]];
}

export interface ChartTableProps {
  caption: string;
  headers: string[];
  rows: ChartTableRow[];
}

/** The numbers behind a chart. Long tables scroll inside the card. */
export function ChartTable({ caption, headers, rows }: ChartTableProps) {
  return (
    <Table.ScrollArea
      // Also contains the hidden caption, which would otherwise widen the page.
      position="relative"
      maxH="72"
      borderWidth="1px"
      borderRadius="lg"
      // Lets people scroll it with the keyboard.
      tabIndex={0}
      role="region"
      aria-label={caption}
      focusVisibleRing="outside"
    >
      <Table.Root size="sm" stickyHeader>
        <caption>
          <VisuallyHidden>{caption}</VisuallyHidden>
        </caption>
        <Table.Header>
          <Table.Row>
            {headers.map((header, index) => (
              <Table.ColumnHeader
                key={header}
                scope="col"
                color="fg.muted"
                textAlign={index === 0 ? 'start' : 'end'}
              >
                {header}
              </Table.ColumnHeader>
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.map(({ id, cells: [name, ...values] }) => (
            <Table.Row key={id} bg="transparent">
              <Table.ColumnHeader
                scope="row"
                fontWeight="normal"
                textAlign="start"
                // Long form names wrap, so the numbers stay in view.
                whiteSpace="normal"
                overflowWrap="anywhere"
                minW="28"
              >
                {name}
              </Table.ColumnHeader>
              {values.map((value, index) => (
                <Table.Cell
                  key={headers[index + 1]}
                  textAlign="end"
                  fontVariantNumeric="tabular-nums"
                >
                  {value}
                </Table.Cell>
              ))}
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Table.ScrollArea>
  );
}
