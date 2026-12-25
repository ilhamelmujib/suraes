(function_declaration
  body: (block "{" (_)* @function.inside "}")) @function.around

(struct_declaration
  body: (member_list "{" (_)* @class.inside "}")) @class.around
(class_declaration
  body: (member_list "{" (_)* @class.inside "}")) @class.around
(enum_declaration
  body: (enum_body "{" (_)* @class.inside "}")) @class.around
(protocol_declaration
  body: (protocol_body "{" (_)* @class.inside "}")) @class.around

(line_comment)+ @comment.around
(doc_comment)+ @comment.around
(block_comment) @comment.around
