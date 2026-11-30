// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {ChainedCommands, Editor} from '@tiptap/core'

import type {RichTextEditorButtonProps} from '../type'

import {useMemorizedValue} from 'react-generic-tools'

import {createContext, useContext} from 'react'

import IconButton from '#implementations/IconButton'

import WrapTooltip from '../../Wrapper/WrapTooltip'
// endregion
const EditorContext = createContext<Editor | null>(null)

/**
 * Renders a rich text editor menu button reflecting the editor's current
 * enabled and active state.
 * @param properties - Button properties.
 * @param properties.action - Command to run on click.
 * @param properties.activeIndicator - Mark or node name indicating whether the
 * button is checked.
 * @param properties.checkedIconName - Icon to show in checked state.
 * @param properties.enabledIndicator - Command determining whether the button
 * is enabled; "null" enables it always.
 * @param properties.iconName - Icon to show.
 * @param properties.label - Description used as tooltip and aria label.
 * @returns React element or "null" if no editor is available.
 */
const Button = ({
    action, activeIndicator, checkedIconName, enabledIndicator, iconName, label
}: RichTextEditorButtonProps) => {
    const editor = useContext(EditorContext)

    if (!editor)
        return null

    let enabled = true
    if (enabledIndicator)
        enabled = enabledIndicator(editor.can().chain().focus()).run()
    else if (enabledIndicator !== null)
        enabled = action(editor.can().chain().focus()).run()

    const checked =
        Boolean(activeIndicator && editor.isActive(activeIndicator))

    const description = label ?? activeIndicator ?? iconName

    return <WrapTooltip value={description}>
        <IconButton
            value={checked}
            disabled={!enabled}

            classNames={checked ? ['mdc-icon-button--checked'] : []}

            onClick={useMemorizedValue(
                (event) => {
                    event.stopPropagation()
                    action(editor.chain().focus()).run()
                },
                action,
                editor
            )}

            size="extra-small"

            icon={iconName}
            onIcon={checkedIconName ?? iconName}

            domNodeProperties={{'aria-label': description}}
        />
    </WrapTooltip>
}

/**
 * Renders the rich text editor menu bar with history, mark and node buttons.
 * @param properties - Component properties.
 * @param properties.editor - Editor instance to control.
 * @returns React element or "null" if no editor is given.
 */
const Index = ({editor}: {editor: Editor | null}) => {
    if (!editor)
        return null

    return <span className="richtext-editor-menu-bar">
        <EditorContext.Provider value={editor}>
            <span className="richtext-editor-menu-bar__history">
                <Button
                    action={(command: ChainedCommands) => command.undo()}
                    iconName="undo"
                />
                <Button
                    action={(command: ChainedCommands) => command.redo()}
                    iconName="redo"
                />
            </span>

            <span className="richtext-editor-menu-bar__marks">
                <Button
                    action={(command: ChainedCommands) =>
                        command.unsetAllMarks()
                    }
                    enabledIndicator={null}
                    iconName="format_clear"
                    label="clear formatting"
                />

                <Button
                    action={(command: ChainedCommands) => command.toggleBold()}
                    activeIndicator="bold"
                    iconName="format_bold"
                />
                <Button
                    action={(command: ChainedCommands) =>
                        command.toggleItalic()
                    }
                    activeIndicator="italic"
                    iconName="format_italic"
                />
                <Button
                    action={(command: ChainedCommands) =>
                        command.toggleStrike()
                    }
                    activeIndicator="strike"
                    iconName="format_strikethrough"
                    label="strikethrough"
                />
            </span>

            <span className="richtext-editor-menu-bar__nodes">
                <Button
                    action={(command: ChainedCommands) => command.clearNodes()}
                    enabledIndicator={null}
                    iconName="layers_clear"
                    label="clear markup"
                />

                <Button
                    action={(command: ChainedCommands) =>
                        command.toggleHeading({level: 2})
                    }
                    enabledIndicator={null}
                    activeIndicator="heading"
                    iconName="title"
                    label="headline"
                />
                <Button
                    action={(command: ChainedCommands) =>
                        command.setParagraph()
                    }
                    enabledIndicator={null}
                    activeIndicator="paragraph"
                    iconName="segment"
                />

                <Button
                    action={(command: ChainedCommands) =>
                        command.toggleBulletList()
                    }
                    enabledIndicator={null}
                    activeIndicator="bulletList"
                    iconName="format_list_bulleted"
                    label="Unordered List"
                />
                <Button
                    action={(command: ChainedCommands) =>
                        command.toggleOrderedList()
                    }
                    enabledIndicator={null}
                    activeIndicator="orderedList"
                    iconName="format_list_numbered"
                    label="Ordered List"
                />

                <Button
                    action={(command: ChainedCommands) =>
                        command.setHardBreak()
                    }
                    enabledIndicator={null}
                    iconName="insert_page_break"
                    label="Hard break"
                />
            </span>
        </EditorContext.Provider>
    </span>
}

export default Index
