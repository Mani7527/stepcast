interface Props extends Omit<React.ComponentProps<"textarea">, "value" | "onChange" | "rows"> {
  value: string;
  onChange: (value: string) => void;
  /** For text without line breaks, such as a title. */
  single?: boolean;
}

/** A text box that is as high as its text, so all of it can be read. An invisible copy of the text behind it makes the room. */
export default function GrowingText({ value, onChange, single, className, placeholder, ...rest }: Props) {
  return (
    <div
      // The space gives an empty last line its height.
      data-text={`${value || placeholder || ""} `}
      className={`grid grid-cols-1 focus-within:ring-2 focus-within:ring-brand after:invisible after:col-start-1 after:row-start-1 after:px-2 after:py-1 after:wrap-anywhere after:whitespace-pre-wrap after:content-[attr(data-text)] ${className}`}
    >
      <textarea
        rows={1}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(single ? e.target.value.replace(/\s*\n\s*/g, " ") : e.target.value)}
        onKeyDown={(e) => {
          if (single && e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault();
        }}
        className="col-start-1 row-start-1 resize-none overflow-hidden px-2 py-1 wrap-anywhere placeholder:text-faint focus:outline-hidden"
        {...rest}
      />
    </div>
  );
}
